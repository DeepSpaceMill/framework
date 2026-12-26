import {
  animated,
  easings,
  getStageSize,
  type Live2dCommand,
  type Live2dEvent,
  type Live2dMetadata,
  type Node,
  useIsSeeking,
  useIsSkipping,
  useSpring,
} from '@momoyu-ink/kit';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Live2dNode, useGameStateSection, useGameStateStore } from '../state/game';

/**
 * Live2D model layer.
 *
 * Mirrors the free sprite actor's structure: the handler writes the model state,
 * this layer renders it, and one-shot motions are dispatched from an effect
 * keyed on the request seq. Models fade in and out with a plain opacity spring
 * instead of a transition boundary, because the transition boundary remounts
 * its children on every switch and a remount would reload the model.
 */
export function Live2dActor() {
  const stageSize = getStageSize();
  const live2dStore = useGameStateStore().live2d;
  const live2dState = useGameStateSection('live2d');

  // biome-ignore lint/correctness/useExhaustiveDependencies: this must react to snapshot changes while mutating the live store, matching the free sprite actor.
  useLayoutEffect(() => {
    for (const node of Object.values(live2dStore.nodes)) {
      if (node.presence === 'entering' && !node.visible) {
        node.visible = true;
        node.presence = 'present';
      }
    }
  }, [live2dStore, live2dState.nodes]);

  const handleExited = useCallback(
    (name: string) => {
      const node = live2dStore.nodes[name];
      if (node?.presence === 'leaving' && !node.visible) {
        delete live2dStore.nodes[name];
      }
    },
    [live2dStore],
  );

  const nodes = Object.values(live2dState.nodes).sort((a, b) =>
    a.zIndex !== b.zIndex ? a.zIndex - b.zIndex : a.order - b.order,
  );

  return (
    <container label="Live2D 层" x={stageSize.width / 2} y={stageSize.height} hitTestSelf={false}>
      {nodes.map((node) => (
        <Live2dModelView key={node.name} name={node.name} fallbackNode={node} onExited={handleExited} />
      ))}
    </container>
  );
}

/** Runs a node command, turning sync throws and async rejections into warnings. */
function dispatch(node: Node | null, command: Live2dCommand) {
  if (!node) return;

  try {
    const result = node.executeCommand(command as Parameters<Node['executeCommand']>[0]);
    if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
      (result as Promise<unknown>).catch((error: unknown) => console.warn('[live2d]', command, error));
    }
  } catch (error) {
    console.warn('[live2d]', command, error);
  }
}

interface Live2dModelViewProps {
  name: string;
  fallbackNode: Live2dNode;
  onExited: (name: string) => void;
}

function Live2dModelView({ name, fallbackNode, onExited }: Live2dModelViewProps) {
  const live2dState = useGameStateSection('live2d');
  const skipping = useIsSkipping();
  const seeking = useIsSeeking();
  const shouldSkipVisuals = skipping || seeking;
  const liveNode = live2dState.nodes[name];
  const model = liveNode ?? fallbackNode;
  const nodeRef = useRef<Node>(null);
  const [metadata, setMetadata] = useState<Live2dMetadata | null>(null);
  const ready = metadata !== null;
  const appliedMotionSeq = useRef(-1);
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: src is the trigger; the body only resets local state and refs.
  useEffect(() => {
    setMetadata(null);
    appliedMotionSeq.current = -1;
    errorReported.current = false;
  }, [model.src]);

  useEffect(() => {
    if (!leaving) return;

    const timer = setTimeout(() => onExited(name), shouldSkipVisuals ? 0 : model.fadeTime);
    return () => clearTimeout(timer);
  }, [leaving, model.fadeTime, name, onExited, shouldSkipVisuals]);

  // Declarative state is command-only on the node, so it is re-applied whenever
  // the model becomes ready or the state itself changes.
  useEffect(() => {
    if (!ready) return;

    if (model.expression) {
      dispatch(nodeRef.current, { subCommand: 'setExpression', name: model.expression });
    } else {
      dispatch(nodeRef.current, { subCommand: 'stopExpression' });
    }
  }, [ready, model.expression]);

  useEffect(() => {
    if (!ready) return;

    const values = Object.entries(model.parameters);
    if (values.length === 0) {
      dispatch(nodeRef.current, { subCommand: 'resetParameters' });
      return;
    }

    dispatch(nodeRef.current, { subCommand: 'setParameters', values: Object.fromEntries(values) });
  }, [ready, model.parameters]);

  useEffect(() => {
    if (!ready) return;

    for (const [part, opacity] of Object.entries(model.parts)) {
      dispatch(nodeRef.current, { subCommand: 'setPartOpacity', id: part, value: opacity });
    }
  }, [ready, model.parts]);

  useEffect(() => {
    const motion = model.motion;
    if (!ready || !motion || appliedMotionSeq.current === motion.seq) return;

    appliedMotionSeq.current = motion.seq;
    dispatch(nodeRef.current, {
      subCommand: 'startMotion',
      group: motion.group,
      index: motion.index,
      priority: motion.priority,
      fadeIn: motion.fadeIn,
      fadeOut: motion.fadeOut,
      loop: motion.loop,
    });
  }, [ready, model.motion]);

  const handleReady = useCallback((event: Extract<Live2dEvent, { type: 'ready' }>) => {
    setMetadata(event);
  }, []);

  const handleHit = useCallback(
    (event: Extract<Live2dEvent, { type: 'hit' }>) => {
      console.info(`[live2d] "${name}" hit area "${event.area}" at (${event.x}, ${event.y})`);
    },
    [name],
  );

  const handleError = useCallback(
    (event: Extract<Live2dEvent, { type: 'error' }>) => {
      if (errorReported.current) return;

      errorReported.current = true;
      console.warn(`[live2d] "${name}" is unavailable: ${event.message}`);
    },
    [name],
  );

  const fitScale =
    model.fitHeight && metadata && metadata.canvas.height > 0 ? model.fitHeight / metadata.canvas.height : 1;

  return (
    <animated.container
      label={`Live2D 容器:${name}`}
      x={springs.x}
      y={springs.y}
      scale={springs.scale}
      rotation={springs.rotation}
      opacity={springs.opacity}
      visible={liveNode !== undefined}
      // Layout wrappers are not visuals: without this they take every pointer hit
      // over the model, and the live2d node below never receives pointer events.
      hitTestSelf={false}
    >
      <container label={`Live2D 适配:${name}`} scale={fitScale} hitTestSelf={false}>
        <animated.live2d
          ref={nodeRef}
          label={`Live2D:${name}`}
          src={model.src}
          visible={ready}
          pivot={model.pivot}
          tint={springs.tint}
          // Pointer following and hit reporting only work when the node is a hit target.
          interactive={isShown && (model.options.look || model.options.hitTest)}
          hitTestSelf={isShown && (model.options.look || model.options.hitTest)}
          physics={model.options.physics}
          pose={model.options.pose}
          blink={model.options.blink}
          breath={model.options.breath}
          look={model.options.look}
          idle={model.options.idle}
          hitTest={model.options.hitTest}
          onReady={handleReady}
          onHit={handleHit}
          onError={handleError}
        />
      </container>
    </animated.container>
  );
}
