import {
  animated,
  easings,
  getStageSize,
  type Node,
  type SpineCommand,
  type SpineEvent,
  type SpineMetadata,
  useIsSeeking,
  useIsSkipping,
  useSpring,
} from '@momoyu-ink/kit';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type SpineNode, useGameStateSection, useGameStateStore } from '../state/game';

/**
 * Spine model layer.
 *
 * Same shape as the Live2D layer: state drives the node props, one-shot requests
 * are dispatched from an effect keyed on their seq, and presence is a plain
 * opacity fade so the model is never remounted by a transition boundary.
 */
export function SpineActor() {
  const stageSize = getStageSize();
  const spineStore = useGameStateStore().spine;
  const spineState = useGameStateSection('spine');

  // biome-ignore lint/correctness/useExhaustiveDependencies: this must react to snapshot changes while mutating the live store, matching the free sprite actor.
  useLayoutEffect(() => {
    for (const node of Object.values(spineStore.nodes)) {
      if (node.presence === 'entering' && !node.visible) {
        node.visible = true;
        node.presence = 'present';
      }
    }
  }, [spineStore, spineState.nodes]);

  const handleExited = useCallback(
    (name: string) => {
      const node = spineStore.nodes[name];
      if (node?.presence === 'leaving' && !node.visible) {
        delete spineStore.nodes[name];
      }
    },
    [spineStore],
  );

  const nodes = Object.values(spineState.nodes).sort((a, b) =>
    a.zIndex !== b.zIndex ? a.zIndex - b.zIndex : a.order - b.order,
  );

  return (
    <container label="Spine 层" x={stageSize.width / 2} y={stageSize.height} hitTestSelf={false}>
      {nodes.map((node) => (
        <SpineModelView key={node.name} name={node.name} fallbackNode={node} onExited={handleExited} />
      ))}
    </container>
  );
}

/** Runs a node command, turning sync throws and async rejections into warnings. */
function dispatch(node: Node | null, command: SpineCommand) {
  if (!node) return;

  try {
    const result = node.executeCommand(command as Parameters<Node['executeCommand']>[0]);
    if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
      (result as Promise<unknown>).catch((error: unknown) => console.warn('[spine]', command, error));
    }
  } catch (error) {
    console.warn('[spine]', command, error);
  }
}

interface SpineModelViewProps {
  name: string;
  fallbackNode: SpineNode;
  onExited: (name: string) => void;
}

function SpineModelView({ name, fallbackNode, onExited }: SpineModelViewProps) {
  const spineStore = useGameStateStore().spine;
  const spineState = useGameStateSection('spine');
  const skipping = useIsSkipping();
  const seeking = useIsSeeking();
  const shouldSkipVisuals = skipping || seeking;
  const liveNode = spineState.nodes[name];
  const model = liveNode ?? fallbackNode;
  const nodeRef = useRef<Node>(null);
  const [metadata, setMetadata] = useState<SpineMetadata | null>(null);
  const ready = metadata !== null;
  const appliedRequestSeq = useRef(-1);
  const errorReported = useRef(false);

  const leaving = liveNode?.presence === 'leaving';
  const isShown = liveNode?.visible === true && !leaving;
  const targetOpacity = leaving || liveNode === undefined || !liveNode.visible ? 0 : model.opacity;

  const springs = useSpring({
    x: model.x,
    y: model.y,
    scale: model.scale,
    rotation: model.rotation,
    opacity: targetOpacity,
    tint: model.tint ?? '#ffffff',
    config: {
      duration: shouldSkipVisuals ? 0 : model.fadeTime,
      easing: easings.easeInOutCubic,
    },
  });

  // A new model invalidates the metadata and every one-shot request.
  // biome-ignore lint/correctness/useExhaustiveDependencies: src and atlas are the triggers; the body only resets local state and refs.
  useEffect(() => {
    setMetadata(null);
    appliedRequestSeq.current = -1;
    errorReported.current = false;
  }, [model.src, model.atlas]);

  useEffect(() => {
    if (!leaving) return;

    const timer = setTimeout(() => onExited(name), shouldSkipVisuals ? 0 : model.fadeTime);
    return () => clearTimeout(timer);
  }, [leaving, model.fadeTime, name, onExited, shouldSkipVisuals]);

  useEffect(() => {
    const requests = model.requests;
    if (!ready || requests.length === 0) return;

    for (const request of requests) {
      if (request.seq <= appliedRequestSeq.current) continue;
      appliedRequestSeq.current = request.seq;

      switch (request.kind) {
        case 'animation':
          dispatch(nodeRef.current, {
            subCommand: request.mode === 'queue' ? 'addAnimation' : 'setAnimation',
            track: request.track,
            animation: request.animation,
            loop: request.loop,
            mix: request.mix,
            delay: request.delay,
            time: request.time,
          });
          break;
        case 'clearTracks':
          dispatch(nodeRef.current, { subCommand: 'clearTracks', mix: request.mix });
          break;
        case 'attachment':
          dispatch(nodeRef.current, { subCommand: 'setAttachment', slot: request.slot, name: request.attachment });
          break;
        case 'reset':
          if (request.setupPose) {
            dispatch(nodeRef.current, { subCommand: 'resetToSetupPose' });
          }
          if (request.physics) {
            dispatch(nodeRef.current, { subCommand: 'resetPhysics' });
          }
          break;
      }
    }

    const liveStoreNode = spineStore.nodes[name];
    if (liveStoreNode && liveStoreNode.requests.length > 0) {
      liveStoreNode.requests = liveStoreNode.requests.filter((r) => r.seq > appliedRequestSeq.current);
    }
  }, [ready, model.requests, name, spineStore]);

  const handleReady = useCallback((event: Extract<SpineEvent, { type: 'ready' }>) => {
    setMetadata(event);
  }, []);

  const handleHit = useCallback(
    (event: Extract<SpineEvent, { type: 'hit' }>) => {
      console.info(`[spine] "${name}" hit "${event.name}" at (${event.x}, ${event.y})`);
    },
    [name],
  );

  const handleError = useCallback(
    (event: Extract<SpineEvent, { type: 'error' }>) => {
      if (errorReported.current) return;

      errorReported.current = true;
      console.warn(`[spine] "${name}" is unavailable: ${event.message}`);
    },
    [name],
  );

  const fitScale =
    model.fitHeight && metadata && metadata.bounds.height > 0 ? model.fitHeight / metadata.bounds.height : 1;

  return (
    <animated.container
      label={`Spine 容器:${name}`}
      x={springs.x}
      y={springs.y}
      scale={springs.scale}
      rotation={springs.rotation}
      opacity={springs.opacity}
      visible={liveNode !== undefined}
      // Layout wrappers are not visuals: without this they take every pointer hit
      // over the model, and the spine node below never receives pointer events.
      hitTestSelf={false}
    >
      <container label={`Spine 适配:${name}`} scale={fitScale} hitTestSelf={false}>
        <animated.spine
          ref={nodeRef}
          label={`Spine:${name}`}
          src={model.src}
          atlas={model.atlas}
          skin={model.skin}
          visible={ready}
          pivot={model.pivot}
          tint={springs.tint}
          // Hit areas only report when the node is a hit target.
          interactive={isShown && model.hitArea}
          hitTestSelf={isShown && model.hitArea}
          timeScale={model.timeScale}
          paused={model.paused}
          physics={model.physics}
          hitArea={model.hitArea}
          onReady={handleReady}
          onHit={handleHit}
          onError={handleError}
        />
      </container>
    </animated.container>
  );
}
