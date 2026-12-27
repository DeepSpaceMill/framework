import {
  createGameStateContext,
  Tuple2,
  type GameStateStore as KitGameStateStore,
  type RetainMode as KitRetainMode,
  type ShaderSource as KitShaderSource,
} from '@momoyu-ink/kit';
import { CAMERA_DEFAULT_STATE } from '../lib/camera';

export interface Animation {
  fadeTime: number;
}

type KitBuiltinTransitionEffect = Extract<KitShaderSource, { type: 'builtin' }>;
type KitMaskTransitionEffect = Extract<KitBuiltinTransitionEffect, { name: 'mask' }> & {
  /** Asset path for the mask texture rendered in shader channel 2. */
  rule: string;
};

export type BuiltinTransitionEffect = Exclude<KitBuiltinTransitionEffect, { name: 'mask' }> | KitMaskTransitionEffect;

export interface StoryState {
  title: string;
}

export interface BackgroundState extends Animation {
  src: string;
  tint?: string;
  skippable: boolean;
  transitionEffect: BuiltinTransitionEffect;
}

export interface CameraState extends Animation {
  x: number;
  y: number;
  zoom: number;
  depth: number;
  blur: number;
}

export type SceneTransitionPhase = 'stable' | 'prepared' | 'performing';
export type SceneTransitionEffect = BuiltinTransitionEffect;
export type SceneTransitionRetain = KitRetainMode;

export interface SceneTransitionState {
  key: number;
  performKey: number;
  phase: SceneTransitionPhase;
  retain: SceneTransitionRetain;
  effect: SceneTransitionEffect;
  fadeTime: number;
  skippable: boolean;
}

export interface Character extends Animation {
  name?: string;
  src: string;
  presence: 'present' | 'entering' | 'leaving';
  scale: number;
  tint: string;
  visible: boolean;
  x: number;
  y: number;
  pivot: Tuple2;
}

export interface CharacterPreset {
  x?: number;
  y?: number;
  scale?: number;
  tint?: string;
  visible?: boolean;
  pivot?: Tuple2;
  fadeTime?: number;
}

export interface CharacterState {
  presets: Record<string, CharacterPreset>;
  characters: Character[];
  currentSpeaker?: string;
  autoTintEnabled: boolean;
  autoTint: string;
  transitionEffect: BuiltinTransitionEffect;
}

export type FreeSpriteKind = 'image' | 'video' | 'animation';
export type FreeSpritePresence = 'present' | 'entering' | 'leaving';

export interface FreeSpriteResource {
  src: string;
  kind?: FreeSpriteKind;
  animationFormat?: 'apng' | 'webp';
}

export interface FreeSpriteNode extends Animation {
  name: string;
  parent?: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  skewX: number;
  skewY: number;
  anchor: Tuple2;
  pivot: Tuple2;
  opacity: number;
  visible: boolean;
  tint?: string;
  interactive: boolean;
  zIndex: number;
  order: number;
  presence: FreeSpritePresence;
  resource: FreeSpriteResource;
  transitionEffect?: BuiltinTransitionEffect;
}

export interface FreeSpriteState {
  nodes: Record<string, FreeSpriteNode>;
  defaultTransitionEffect: BuiltinTransitionEffect;
  nextOrder: number;
}

export type ModelPresence = 'present' | 'entering' | 'leaving';

export type SpinePhysicsMode = 'none' | 'pose' | 'update';

/** Toggles forwarded to the `live2d` node as props. */
export interface Live2dOptions {
  physics: boolean;
  pose: boolean;
  blink: boolean;
  breath: boolean;
  look: boolean;
  idle: boolean;
  hitTest: boolean;
}

/**
 * One-shot motion request. The seq bump is what makes the actor dispatch it;
 * the request itself is never stored in a save.
 */
export interface Live2dMotionRequest {
  group: string;
  index: number;
  priority?: number;
  fadeIn?: number;
  fadeOut?: number;
  loop: boolean;
  seq: number;
}

export interface Live2dNode extends Animation {
  name: string;
  src: string;
  presence: ModelPresence;
  x: number;
  y: number;
  scale: number;
  /** Target height in stage units; the actor derives the scale from `ready` metadata. */
  fitHeight?: number;
  pivot: Tuple2;
  rotation: number;
  opacity: number;
  visible: boolean;
  tint?: string;
  zIndex: number;
  order: number;
  options: Live2dOptions;
  /** `''` means no expression. */
  expression: string;
  /** Parameter overrides only; the model's own defaults stay untouched. */
  parameters: Record<string, number>;
  parts: Record<string, number>;
  motion?: Live2dMotionRequest;
}

export interface Live2dState {
  nodes: Record<string, Live2dNode>;
  nextOrder: number;
}

/** One-shot track request; `mode` picks `setAnimation` or `addAnimation`. */
export interface SpineAnimationRequest {
  kind: 'animation';
  track: number;
  animation: string;
  loop: boolean;
  mix?: number;
  delay?: number;
  time?: number;
  mode: 'replace' | 'queue';
  seq: number;
}

/**
 * One-shot Spine request. Expressions, skins and playback settings are state
 * (node props); everything that has to happen once is a request.
 */
export type SpineRequest =
  | SpineAnimationRequest
  | { kind: 'clearTracks'; mix?: number; seq: number }
  | { kind: 'attachment'; slot: string; attachment: string; seq: number }
  | { kind: 'reset'; setupPose: boolean; physics: boolean; seq: number };

export interface SpineNode extends Animation {
  name: string;
  src: string;
  /** Empty means "next to the skeleton". */
  atlas: string;
  /** Empty means the model's default skin. */
  skin: string;
  timeScale: number;
  paused: boolean;
  physics: SpinePhysicsMode;
  hitArea: boolean;
  presence: ModelPresence;
  x: number;
  y: number;
  scale: number;
  /** Target height in stage units; the actor derives the scale from `ready` metadata. */
  fitHeight?: number;
  pivot: Tuple2;
  rotation: number;
  opacity: number;
  visible: boolean;
  tint?: string;
  zIndex: number;
  order: number;
  requests: SpineRequest[];
}

export interface SpineState {
  nodes: Record<string, SpineNode>;
  nextOrder: number;
}

export interface TextBoxAvatarConfig {
  src: string;
  enable: boolean;
  offsetX: number;
  offsetY: number;
  /** Horizontal retreat applied to the text and name area when visible. */
  spacing: number;
}

export interface TextBoxAvatarForConfig extends TextBoxAvatarConfig {
  character: string;
  name?: string;
}

export interface TextStyle {
  fontSize?: number;
  fillColor?: string;
  lineHeight?: number;
  indent?: number;
  stroke?: boolean;
  shadow?: boolean;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowBlur?: number;
  shadowWidth?: number;
}

export interface TextEntry {
  name: string;
  text: string;
  avatarName: string;
}

export interface TextBoxState {
  mode: 'adv' | 'nvl';
  entries: TextEntry[];
  showName?: boolean;
  paragraphGap?: number;
  pastColorEnabled?: boolean;
  pastFillColor?: string;
  pastFadeTime?: number;
  x?: number;
  y?: number;
  visible: boolean;
  hideReason?: 'command' | 'manual';
  shouldClear?: boolean;
  shouldAddNewline?: boolean;
  // Runtime print config overrides set by textBox command.
  printMode?: 'instant' | 'typewriter' | 'printer';
  printSpeed?: number;
  textStyle: TextStyle;
  avatar: TextBoxAvatarConfig;
  avatarFor: TextBoxAvatarForConfig[];
}

export interface BGMState {
  src: string;
  loop: boolean;
  volume: number;
  fadeTime?: number;
  /** When true, the scenario is held until the BGM finishes playing naturally. */
  waitForEnd: boolean;
}

export interface VoiceState {
  src: string;
  channel: string;
  volume: number;
  /** When true, the scenario is held until the voice finishes playing naturally. */
  waitForEnd: boolean;
}

export interface SfxState {
  seq: number;
  src: string;
  loop: boolean;
  volume: number;
  fadeTime?: number;
  /** When true, the scenario is held until the SFX finishes playing naturally. */
  waitForEnd: boolean;
  stopSeq: number;
  stopFadeTime?: number;
}

export interface SoundState {
  seq: number;
  channel: string;
  src: string;
  loop: boolean;
  volume: number;
  fadeTime?: number;
  /** When true, the scenario is held until the sound finishes playing naturally. */
  waitForEnd: boolean;
  stopSeq: number;
  stopChannel: string;
  stopFadeTime?: number;
}

export interface SelectionOption {
  text: string;
  value: string | number;
}

export interface SelectionState {
  visible: boolean;
  options: SelectionOption[];
  saveTo?: string;
}

export interface VideoState {
  // Whether the fullscreen video is currently active. Stays true throughout
  // play-in, playback, and play-out; only flips to false after the leave
  // animation finishes inside VideoActor.
  visible: boolean;
  src: string;
  fadeTime: number;
  skippable: boolean;
}

// Main game state interface
export interface GameState {
  story: StoryState;
  background: BackgroundState;
  camera: CameraState;
  sceneTransition: SceneTransitionState;
  character: CharacterState;
  freeSprite: FreeSpriteState;
  live2d: Live2dState;
  spine: SpineState;
  textbox: TextBoxState;
  bgm: BGMState;
  voice: VoiceState;
  sfx: SfxState;
  sound: SoundState;
  selection: SelectionState;
  video: VideoState;
}

const gameStateDefaults: GameState = {
  story: {
    title: '',
  },
  background: {
    src: '',
    fadeTime: 1000,
    skippable: false,
    transitionEffect: { type: 'builtin', name: 'crossfade' },
  },
  camera: {
    x: CAMERA_DEFAULT_STATE.x,
    y: CAMERA_DEFAULT_STATE.y,
    zoom: CAMERA_DEFAULT_STATE.zoom,
    depth: CAMERA_DEFAULT_STATE.depth,
    blur: CAMERA_DEFAULT_STATE.blur,
    fadeTime: CAMERA_DEFAULT_STATE.fadeTime,
  },
  sceneTransition: {
    key: 0,
    performKey: 0,
    phase: 'stable',
    retain: 'static',
    effect: { type: 'builtin', name: 'crossfade' },
    fadeTime: 0,
    skippable: false,
  },
  character: {
    presets: {
      left: { x: -560, y: 0 },
      center: { x: 0, y: 0 },
      right: { x: 560, y: 0 },
    },
    characters: [],
    currentSpeaker: undefined,
    autoTintEnabled: true,
    autoTint: '#666',
    transitionEffect: { type: 'builtin', name: 'crossfade' },
  },
  freeSprite: {
    nodes: {},
    defaultTransitionEffect: { type: 'builtin', name: 'crossfade' },
    nextOrder: 1,
  },
  live2d: {
    nodes: {},
    nextOrder: 1,
  },
  spine: {
    nodes: {},
    nextOrder: 1,
  },
  textbox: {
    mode: 'adv',
    entries: [],
    visible: true,
    hideReason: undefined,
    printMode: undefined,
    printSpeed: undefined,
    textStyle: {},
    avatar: {
      src: '',
      enable: false,
      offsetX: 0,
      offsetY: 0,
      spacing: 0,
    },
    avatarFor: [],
  },
  bgm: {
    src: '',
    loop: true,
    volume: 1.0,
    fadeTime: undefined,
    waitForEnd: false,
  },
  voice: {
    src: '',
    channel: '',
    volume: 1.0,
    waitForEnd: false,
  },
  sfx: {
    seq: 0,
    src: '',
    loop: false,
    volume: 1.0,
    fadeTime: undefined,
    waitForEnd: false,
    stopSeq: 0,
    stopFadeTime: undefined,
  },
  sound: {
    seq: 0,
    channel: '',
    src: '',
    loop: false,
    volume: 1.0,
    fadeTime: undefined,
    waitForEnd: false,
    stopSeq: 0,
    stopChannel: '',
    stopFadeTime: undefined,
  },
  selection: {
    visible: false,
    options: [],
    saveTo: undefined,
  },
  video: {
    visible: false,
    src: '',
    fadeTime: 0,
    skippable: false,
  },
};

export const {
  gameState,
  snapshotGameState,
  syncGameState,
  resetGameState,
  GameStateProvider,
  useGameStateStore,
  useGameStateSection,
} = createGameStateContext<GameState>(gameStateDefaults);

export type GameStateStore = KitGameStateStore<GameState>;
