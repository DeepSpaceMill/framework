import {
  executePluginCommand,
  getNavigator,
  getSeekingType,
  setLocalVariable,
  TextLine,
  type Tuple2,
  type CommandHandler,
  type TextLineHandler,
} from '@momoyu-ink/kit';
import {
  gameState,
  resetGameState,
  type FreeSpriteNode,
  type Live2dNode,
  type Live2dOptions,
  type SpineNode,
  type BuiltinTransitionEffect,
  type SceneTransitionEffect,
  type TextBoxAvatarConfig,
} from '../state/game';
import { GamePage } from '../state/ui';
import { writeCurrentGameStateToScenario } from '../utils/scenarioGameState';
import { ScenarioCommandSchemaType } from './commands';
import { resolveCameraTarget } from '../lib/camera';
import { getSoundAudioChannel, getVoiceAudioChannel } from '../lib/audioChannels';

function recordBacklog(control: { record(meta: Record<string, any>): string }, meta: Record<string, any>) {
  if (getSeekingType() === 'warp') {
    return;
  }

  writeCurrentGameStateToScenario();
  control.record(meta);
}

function parseTextLeading(leading: string | null | undefined) {
  const parts = leading?.split('|').map((part) => part.trim()) ?? [];

  return {
    speaker: parts[0] ?? '',
    voice: parts[1] ?? '',
    avatarName: parts[2] ?? '',
  };
}

function applyAvatarPatch(
  target: TextBoxAvatarConfig,
  patch: {
    src?: string;
    enable?: boolean;
    offsetX?: number;
    offsetY?: number;
    spacing?: number;
  },
) {
  if (patch.src !== undefined) {
    target.src = patch.src;
    if (patch.enable === undefined) {
      target.enable = true;
    }
  }

  if (patch.enable !== undefined) target.enable = patch.enable;
  if (patch.offsetX !== undefined) target.offsetX = patch.offsetX;
  if (patch.offsetY !== undefined) target.offsetY = patch.offsetY;
  if (patch.spacing !== undefined) target.spacing = patch.spacing;
}

function toBuiltinTransitionEffect(
  cmd: Extract<ScenarioCommandSchemaType, { effect: string }>,
): BuiltinTransitionEffect {
  const { command: _, effect, fadeTime: __, skippable: ___, noWait: ____, name: _____, ...otherArgs } = cmd as typeof cmd & {
    fadeTime?: number;
    skippable?: boolean;
    noWait?: boolean;
    name?: string;
  };

  return { type: 'builtin', name: effect, ...otherArgs } as BuiltinTransitionEffect;
}

function getDefaultFreeSpriteNode(name: string, src: string): FreeSpriteNode {
  return {
    name,
    parent: undefined,
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    skewX: 0,
    skewY: 0,
    anchor: [0, 0],
    pivot: [0, 0],
    opacity: 1,
    visible: false,
    tint: undefined,
    interactive: false,
    zIndex: 0,
    order: gameState.freeSprite.nextOrder++,
    presence: 'entering',
    fadeTime: 500,
    resource: {
      src,
    },
    transitionEffect: undefined,
  };
}

function findFreeSpriteNode(name: string): FreeSpriteNode | undefined {
  return gameState.freeSprite.nodes[name];
}

function freeSpriteExists(name: string): boolean {
  return gameState.freeSprite.nodes[name] !== undefined;
}

function assertFreeSpriteParentExists(name: string | undefined): boolean {
  if (name === undefined) {
    return true;
  }

  if (!freeSpriteExists(name)) {
    console.error(`freeSprite: parent "${name}" not found`);
    return false;
  }

  return true;
}

function isDescendantOfFreeSprite(targetName: string, ancestorName: string): boolean {
  let current = findFreeSpriteNode(targetName);

  while (current?.parent) {
    if (current.parent === ancestorName) {
      return true;
    }

    current = findFreeSpriteNode(current.parent);
  }

  return false;
}

function markFreeSpriteSubtreeLeaving(name: string, fadeMs: number): void {
  const node = findFreeSpriteNode(name);
  if (!node) {
    return;
  }

  node.fadeTime = fadeMs;
  node.visible = false;
  node.presence = 'leaving';

  for (const child of Object.values(gameState.freeSprite.nodes)) {
    if (child.parent === name) {
      markFreeSpriteSubtreeLeaving(child.name, fadeMs);
    }
  }
}

function applyFreeSpritePatch(
  node: FreeSpriteNode,
  patch: Partial<
    Pick<
      FreeSpriteNode,
      'parent' | 'x' | 'y' | 'scaleX' | 'scaleY' | 'rotation' | 'skewX' | 'skewY' | 'anchor' | 'pivot' | 'opacity' | 'visible' | 'tint' | 'interactive' | 'zIndex' | 'fadeTime'
    >
  >,
  resourcePatch?: Partial<FreeSpriteNode['resource']>,
) {
  if (patch.parent !== undefined) node.parent = patch.parent;
  if (patch.x !== undefined) node.x = patch.x;
  if (patch.y !== undefined) node.y = patch.y;
  if (patch.scaleX !== undefined) node.scaleX = patch.scaleX;
  if (patch.scaleY !== undefined) node.scaleY = patch.scaleY;
  if (patch.rotation !== undefined) node.rotation = patch.rotation;
  if (patch.skewX !== undefined) node.skewX = patch.skewX;
  if (patch.skewY !== undefined) node.skewY = patch.skewY;
  if (patch.anchor !== undefined) node.anchor = patch.anchor;
  if (patch.pivot !== undefined) node.pivot = patch.pivot;
  if (patch.opacity !== undefined) node.opacity = patch.opacity;
  if (patch.visible !== undefined) node.visible = patch.visible;
  if (patch.tint !== undefined) node.tint = patch.tint;
  if (patch.interactive !== undefined) node.interactive = patch.interactive;
  if (patch.zIndex !== undefined) node.zIndex = patch.zIndex;
  if (patch.fadeTime !== undefined) node.fadeTime = patch.fadeTime;

  if (resourcePatch?.src !== undefined) node.resource.src = resourcePatch.src;
  if (resourcePatch?.kind !== undefined) node.resource.kind = resourcePatch.kind;
  if (resourcePatch?.animationFormat !== undefined) node.resource.animationFormat = resourcePatch.animationFormat;
}

// ---------------------------------------------------------------------------
// Text command handlers
// ---------------------------------------------------------------------------

/** Display text via the text command. */
export const handleText: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'text') return;

  let tailing = '';

  if (!cmd.clear) {
    tailing += '+';
  }

  if (!cmd.newline) {
    tailing += '&';
  }

  if (cmd.autoAdvance) {
    tailing += '!';
  }

  const textLine: TextLine = {
    leading: cmd.name ?? null,
    text: cmd.content ?? null,
    tailing: tailing,
  };

  handleTextLine(textLine, control);
};

/** Clear text box content. */
export const handleTextClear: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'textClear') return;
  gameState.textbox.entries.length = 0;
  gameState.textbox.shouldClear = undefined;
  gameState.textbox.shouldAddNewline = undefined;
  gameState.character.currentSpeaker = undefined;
  // auto-advance
};

/** Configure text box rendering properties. Only updates explicitly provided fields. */
export const handleTextBox: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'textBox') return;
  const tb = gameState.textbox;
  if (cmd.mode !== undefined) tb.mode = cmd.mode;
  if (cmd.showName !== undefined) tb.showName = cmd.showName;
  if (cmd.paragraphGap !== undefined) tb.paragraphGap = cmd.paragraphGap;
  if (cmd.pastColorEnabled !== undefined) tb.pastColorEnabled = cmd.pastColorEnabled;
  if (cmd.pastFillColor !== undefined) tb.pastFillColor = cmd.pastFillColor;
  if (cmd.pastFadeTime !== undefined) tb.pastFadeTime = cmd.pastFadeTime;
  if (cmd.position !== undefined) {
    tb.x = cmd.position[0];
    tb.y = cmd.position[1];
  }
  if (cmd.printMode !== undefined) tb.printMode = cmd.printMode;
  if (cmd.printSpeed !== undefined) tb.printSpeed = cmd.printSpeed;
  if (cmd.fontSize !== undefined) tb.textStyle.fontSize = cmd.fontSize;
  if (cmd.fillColor !== undefined) tb.textStyle.fillColor = cmd.fillColor;
  if (cmd.lineHeight !== undefined) tb.textStyle.lineHeight = cmd.lineHeight;
  if (cmd.indent !== undefined) tb.textStyle.indent = cmd.indent;
  if (cmd.stroke !== undefined) tb.textStyle.stroke = cmd.stroke;
  if (cmd.shadow !== undefined) tb.textStyle.shadow = cmd.shadow;
  if (cmd.strokeColor !== undefined) tb.textStyle.strokeColor = cmd.strokeColor;
  if (cmd.strokeWidth !== undefined) tb.textStyle.strokeWidth = cmd.strokeWidth;
  if (cmd.shadowColor !== undefined) tb.textStyle.shadowColor = cmd.shadowColor;
  if (cmd.shadowOffsetX !== undefined) tb.textStyle.shadowOffsetX = cmd.shadowOffsetX;
  if (cmd.shadowOffsetY !== undefined) tb.textStyle.shadowOffsetY = cmd.shadowOffsetY;
  if (cmd.shadowBlur !== undefined) tb.textStyle.shadowBlur = cmd.shadowBlur;
  if (cmd.shadowWidth !== undefined) tb.textStyle.shadowWidth = cmd.shadowWidth;
  // auto-advance
};

/** Clear runtime textbox style overrides and fall back to UI defaults. */
export const handleTextBoxReset: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'textBoxReset') return;
  gameState.textbox.printMode = undefined;
  gameState.textbox.printSpeed = undefined;
  gameState.textbox.textStyle = {};
  gameState.textbox.showName = undefined;
  gameState.textbox.paragraphGap = undefined;
  gameState.textbox.pastColorEnabled = undefined;
  gameState.textbox.pastFillColor = undefined;
  gameState.textbox.pastFadeTime = undefined;
  // auto-advance
};

/** Show text box. */
export const handleTextBoxShow: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'textBoxShow') return;
  gameState.textbox.hideReason = undefined;
  gameState.textbox.visible = true;
  // auto-advance
};

/** Hide text box. */
export const handleTextBoxHide: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'textBoxHide') return;
  gameState.textbox.hideReason = 'command';
  gameState.textbox.visible = false;
  // auto-advance
};

/** Configure direct textbox avatar settings. */
export const handleAvatar: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'avatar') return;

  applyAvatarPatch(gameState.textbox.avatar, cmd);
  // auto-advance
};

/** Configure textbox avatar settings for a specific character and optional avatar name. */
export const handleAvatarFor: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'avatarFor') return;

  const targetName = cmd.name?.trim();
  const entryIndex = gameState.textbox.avatarFor.findIndex(
    (entry) => entry.character === cmd.character && entry.name === targetName,
  );
  const nextEntry =
    entryIndex === -1
      ? {
          src: '',
          enable: true,
          offsetX: 0,
          offsetY: 0,
          spacing: 0,
          character: cmd.character,
          name: targetName,
        }
      : {
          ...gameState.textbox.avatarFor[entryIndex],
          character: cmd.character,
          name: targetName,
        };

  applyAvatarPatch(nextEntry, cmd);

  if (entryIndex !== -1) {
    gameState.textbox.avatarFor.splice(entryIndex, 1, nextEntry);
  } else {
    gameState.textbox.avatarFor.push(nextEntry);
  }
  // auto-advance
};

// ---------------------------------------------------------------------------
// Sound command handlers
// ---------------------------------------------------------------------------

/** Play background music. */
export const handleBgm: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'bgm') return;
  gameState.bgm.loop = cmd.loop;
  gameState.bgm.volume = cmd.volume;
  gameState.bgm.fadeTime = cmd.fadeTime;
  gameState.bgm.waitForEnd = cmd.waitForEnd;
  gameState.bgm.src = cmd.src;
  if (cmd.waitForEnd) {
    control.hold();
  } else if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Stop background music. */
export const handleBgmStop: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'bgmStop') return;
  gameState.bgm.fadeTime = cmd.fadeTime;
  gameState.bgm.src = '';
  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Play a sound effect. */
export const handleSfx: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'sfx') return;
  gameState.sfx.src = cmd.src;
  gameState.sfx.loop = cmd.loop;
  gameState.sfx.volume = cmd.volume;
  gameState.sfx.fadeTime = cmd.fadeTime;
  gameState.sfx.waitForEnd = cmd.waitForEnd;
  gameState.sfx.seq++;
  if (cmd.waitForEnd) {
    control.hold();
  } else if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Stop all sound effects. */
export const handleSfxStop: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'sfxStop') return;
  gameState.sfx.stopFadeTime = cmd.fadeTime;
  gameState.sfx.stopSeq++;
  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Play a voice clip. */
export const handleVoice: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'voice') return;
  gameState.voice.src = cmd.src;
  gameState.voice.channel = getVoiceAudioChannel(cmd.name);
  gameState.voice.volume = cmd.volume;
  gameState.voice.waitForEnd = cmd.waitForEnd;
  if (cmd.waitForEnd) {
    control.hold();
  }
  // auto-advance (non-waitForEnd) — VoiceActor handles audio lifecycle and auto ticket
};

/** Stop voice playback. */
export const handleVoiceStop: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'voiceStop') return;
  // Clearing src signals VoiceActor to cancel any pending ticket and release audio
  gameState.voice.src = '';
  // auto-advance
};

/** Play sound on a named channel. */
export const handleSound: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'sound') return;
  gameState.sound.channel = getSoundAudioChannel(cmd.channel);
  gameState.sound.src = cmd.src;
  gameState.sound.loop = cmd.loop;
  gameState.sound.volume = cmd.volume;
  gameState.sound.fadeTime = cmd.fadeTime;
  gameState.sound.waitForEnd = cmd.waitForEnd;
  gameState.sound.seq++;
  if (cmd.waitForEnd) {
    control.hold();
  } else if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Stop sound on a named channel. */
export const handleSoundStop: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'soundStop') return;
  gameState.sound.stopChannel = getSoundAudioChannel(cmd.channel);
  gameState.sound.stopFadeTime = cmd.fadeTime;
  gameState.sound.stopSeq++;
  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

// ---------------------------------------------------------------------------
// Video command handlers
// ---------------------------------------------------------------------------

/**
 * Play a fullscreen video. Holds the scenario; VideoActor advances via
 * nextLine() once the video ends naturally or is confirmed to be skipped.
 */
export const handleVideo: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'video') return;

  if (getSeekingType() === 'warp') {
    gameState.video.visible = false;
    gameState.video.src = '';
    return;
  }

  gameState.video.src = cmd.src;
  gameState.video.fadeTime = cmd.fadeTime;
  gameState.video.skippable = cmd.skippable;
  gameState.video.visible = true;
  // Block scenario advancement; auto/skip blockers in VideoActor will stop
  // those modes via this hold(). VideoActor calls nextLine() when done.
  control.hold();
};

// ---------------------------------------------------------------------------
// Background command handlers
// ---------------------------------------------------------------------------

/** Change background image with optional fade. */
export const handleBg: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'bg') return;
  gameState.background.src = cmd.src;
  gameState.background.fadeTime = cmd.fadeTime;
  gameState.background.skippable = cmd.skippable;
  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Set background tint color. */
export const handleBgTint: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'bgTint') return;
  gameState.background.fadeTime = cmd.fadeTime;
  gameState.background.skippable = cmd.skippable;
  if (cmd.tint === 'off' || cmd.tint === 'none') {
    gameState.background.tint = undefined;
  } else {
    gameState.background.tint = cmd.tint;
  }
  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Move the stage camera with parallax and background blur. */
export const handleCamera: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'camera') return;

  const target = resolveCameraTarget({
    preset: cmd.preset,
    x: cmd.x,
    y: cmd.y,
    zoom: cmd.zoom,
    depth: cmd.depth,
    blur: cmd.blur,
    fadeTime: cmd.fadeTime,
  });

  gameState.camera.x = target.x;
  gameState.camera.y = target.y;
  gameState.camera.zoom = target.zoom;
  gameState.camera.depth = target.depth;
  gameState.camera.blur = target.blur;
  gameState.camera.fadeTime = target.fadeTime;

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Prepare a full-scene transition without starting playback yet. */
export const handleTransPrepare: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'transPrepare') return;

  if (gameState.sceneTransition.phase !== 'stable') {
    console.warn('transPrepare: called while another transition is still active');
    return;
  }

  gameState.sceneTransition.key += 1;
  gameState.sceneTransition.phase = 'prepared';
  gameState.sceneTransition.retain = cmd.retain;
  // auto-advance
};

/** Start the prepared full-scene transition. */
export const handleTransPerform: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'transPerform') return;

  if (gameState.sceneTransition.phase !== 'prepared') {
    console.warn('transPerform: called without a pending transPrepare');
    return;
  }

  gameState.sceneTransition.performKey += 1;
  gameState.sceneTransition.phase = 'performing';
  const { fadeTime, skippable, noWait } = cmd;
  gameState.sceneTransition.effect = toBuiltinTransitionEffect(cmd) as SceneTransitionEffect;
  gameState.sceneTransition.fadeTime = fadeTime;
  gameState.sceneTransition.skippable = skippable;

  if (!noWait) {
    control.setWaiting(fadeTime, skippable);
  }
};

/** Set the transition effect used by background changes. */
export const handleBgTransEffect: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'bgTransEffect') return;

  gameState.background.transitionEffect = toBuiltinTransitionEffect(cmd);
  // auto-advance
};

/** Set the transition effect used by character changes. */
export const handleCharTransEffect: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'charTransEffect') return;

  gameState.character.transitionEffect = toBuiltinTransitionEffect(cmd);
  // auto-advance
};

// ---------------------------------------------------------------------------
// Character command handlers
// ---------------------------------------------------------------------------

/** Add a character on stage. */
export const handleCharEnter: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'charEnter') return;
  const existingIndex = gameState.character.characters.findIndex((c) => c.name === cmd.name);
  // Look up preset values
  const presetData = cmd.preset ? gameState.character.presets[cmd.preset] : undefined;
  if (cmd.preset && !presetData) {
    console.warn(`Unknown character preset: ${cmd.preset}`);
  }
  const targetVisible = cmd.visible ?? presetData?.visible ?? true;

  if (existingIndex !== -1) {
    const char = gameState.character.characters[existingIndex];
    const wasVisible = char.visible && char.presence !== 'leaving';

    char.src = cmd.src;
    char.x = cmd.x ?? presetData?.x ?? char.x;
    char.y = cmd.y ?? presetData?.y ?? char.y;
    char.scale = cmd.scale ?? presetData?.scale ?? char.scale;
    char.tint = cmd.tint ?? presetData?.tint ?? char.tint;
    char.pivot = cmd.pivot ?? presetData?.pivot ?? char.pivot;
    char.fadeTime = cmd.fadeTime;
    if (targetVisible) {
      if (wasVisible) {
        char.visible = true;
        char.presence = 'present';
      } else {
        char.visible = false;
        char.presence = 'entering';
      }
    } else {
      char.visible = false;
      char.presence = 'present';
    }
  } else {
    gameState.character.characters.push({
      name: cmd.name,
      src: cmd.src,
      presence: targetVisible ? 'entering' : 'present',
      x: cmd.x ?? presetData?.x ?? 0,
      y: cmd.y ?? presetData?.y ?? 0,
      scale: cmd.scale ?? presetData?.scale ?? 1,
      tint: cmd.tint ?? presetData?.tint ?? '#fff',
      pivot: cmd.pivot ?? presetData?.pivot ?? [0.5, 1],
      fadeTime: cmd.fadeTime,
      visible: false,
    });
  }
  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Change an existing character's properties. */
export const handleCharAction: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'charAction') return;
  const char = gameState.character.characters.find((c) => c.name === cmd.name);
  if (!char) {
    console.warn(`charAction: character "${cmd.name}" not found`);
    return;
  }

  // Look up preset values
  const presetData = cmd.preset ? gameState.character.presets[cmd.preset] : undefined;
  if (cmd.preset && !presetData) {
    console.warn(`Unknown character preset: ${cmd.preset}`);
  }
  const targetVisible = cmd.visible ?? presetData?.visible ?? char.visible;

  char.src = cmd.src ?? char.src;
  char.x = cmd.x ?? presetData?.x ?? char.x;
  char.y = cmd.y ?? presetData?.y ?? char.y;
  char.scale = cmd.scale ?? presetData?.scale ?? char.scale;
  char.tint = cmd.tint ?? presetData?.tint ?? char.tint;
  char.pivot = cmd.pivot ?? presetData?.pivot ?? char.pivot;
  char.fadeTime = cmd.fadeTime;
  if (targetVisible) {
    char.visible = true;
    char.presence = 'present';
  } else {
    char.visible = false;
    char.presence = 'present';
  }

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Remove a character from stage. */
export const handleCharLeave: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'charLeave') return;
  const index = gameState.character.characters.findIndex((c) => c.name === cmd.name);
  if (index === -1) return;
  const character = gameState.character.characters[index];

  character.fadeTime = cmd.fadeTime;
  character.visible = false;
  character.presence = 'leaving';
  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Remove all characters from stage. */
export const handleCharClear: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'charClear') return;
  gameState.character.characters.forEach((char) => {
    char.fadeTime = cmd.fadeTime;
    char.visible = false;
    char.presence = 'leaving';
  });
  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Map a character internal name to a display name (stub — full refactor deferred). */
export const handleCharName: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'charName') return;
  // TODO: implement character display name mapping after char system refactor
  console.warn(`charName: "${cmd.name}" -> "${cmd.to}" (not yet implemented)`);
  // auto-advance
};

export const handleCharPreset: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'charPreset') return;
  const preset = gameState.character.presets[cmd.preset] ?? {};
  if (cmd.x !== undefined) preset.x = cmd.x;
  if (cmd.y !== undefined) preset.y = cmd.y;
  if (cmd.scale !== undefined) preset.scale = cmd.scale;
  if (cmd.tint !== undefined) preset.tint = cmd.tint;
  if (cmd.visible !== undefined) preset.visible = cmd.visible;
  if (cmd.pivot !== undefined) preset.pivot = cmd.pivot;
  if (cmd.fadeTime !== undefined) preset.fadeTime = cmd.fadeTime;
  gameState.character.presets[cmd.preset] = preset;
  // auto-advance
};

export const handleCharAutoTint: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'charAutoTint') return;

  gameState.character.autoTintEnabled = cmd.enabled ?? gameState.character.autoTintEnabled;
  gameState.character.autoTint = cmd.tint ?? gameState.character.autoTint;
  // auto-advance
};

// ---------------------------------------------------------------------------
// Free sprite command handlers
// ---------------------------------------------------------------------------

export const handleSprite: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'sprite') return;

  if (!assertFreeSpriteParentExists(cmd.parent)) {
    return;
  }

  const existing = findFreeSpriteNode(cmd.name);
  if (existing) {
    console.warn(`sprite: node "${cmd.name}" already exists, applying partial update`);
    applyFreeSpritePatch(
      existing,
      {
        parent: cmd.parent,
        x: cmd.x,
        y: cmd.y,
        scaleX: cmd.scaleX,
        scaleY: cmd.scaleY,
        rotation: cmd.rotation,
        skewX: cmd.skewX,
        skewY: cmd.skewY,
        anchor: cmd.anchor,
        pivot: cmd.pivot,
        opacity: cmd.opacity,
        visible: cmd.visible,
        tint: cmd.tint,
        interactive: cmd.interactive,
        zIndex: cmd.zIndex,
        fadeTime: cmd.fadeTime,
      },
      {
        src: cmd.src,
        kind: cmd.kind,
        animationFormat: cmd.animationFormat,
      },
    );
    existing.presence = existing.visible ? 'present' : existing.presence;
  } else {
    const targetVisible = cmd.visible ?? true;
    const node = getDefaultFreeSpriteNode(cmd.name, cmd.src);
    applyFreeSpritePatch(
      node,
      {
        parent: cmd.parent,
        x: cmd.x,
        y: cmd.y,
        scaleX: cmd.scaleX,
        scaleY: cmd.scaleY,
        rotation: cmd.rotation,
        skewX: cmd.skewX,
        skewY: cmd.skewY,
        anchor: cmd.anchor,
        pivot: cmd.pivot,
        opacity: cmd.opacity,
        visible: cmd.visible,
        tint: cmd.tint,
        interactive: cmd.interactive,
        zIndex: cmd.zIndex,
        fadeTime: cmd.fadeTime,
      },
      {
        kind: cmd.kind,
        animationFormat: cmd.animationFormat,
      },
    );

    if (targetVisible) {
      node.visible = false;
      node.presence = 'entering';
    } else {
      node.visible = false;
      node.presence = 'present';
    }

    gameState.freeSprite.nodes[cmd.name] = node;
  }

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

export const handleSpriteChange: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'spriteChange') return;

  const node = findFreeSpriteNode(cmd.name);
  if (!node) {
    console.warn(`spriteChange: node "${cmd.name}" not found`);
    return;
  }

  applyFreeSpritePatch(
    node,
    {
      x: cmd.x,
      y: cmd.y,
      scaleX: cmd.scaleX,
      scaleY: cmd.scaleY,
      rotation: cmd.rotation,
      skewX: cmd.skewX,
      skewY: cmd.skewY,
      anchor: cmd.anchor,
      pivot: cmd.pivot,
      opacity: cmd.opacity,
      visible: cmd.visible,
      tint: cmd.tint,
      interactive: cmd.interactive,
      zIndex: cmd.zIndex,
      fadeTime: cmd.fadeTime,
    },
    {
      src: cmd.src,
      kind: cmd.kind,
      animationFormat: cmd.animationFormat,
    },
  );

  if (cmd.visible !== undefined && cmd.visible) {
    node.presence = 'present';
  }

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

export const handleSpriteRemove: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'spriteRemove') return;

  if (!findFreeSpriteNode(cmd.name)) {
    console.warn(`spriteRemove: node "${cmd.name}" not found`);
    return;
  }

  markFreeSpriteSubtreeLeaving(cmd.name, cmd.fadeTime);

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

export const handleSpriteMove: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spriteMove') return;

  const node = findFreeSpriteNode(cmd.name);
  if (!node) {
    console.warn(`spriteMove: node "${cmd.name}" not found`);
    return;
  }

  if (!assertFreeSpriteParentExists(cmd.toParent)) {
    return;
  }

  if (cmd.toParent === cmd.name || (cmd.toParent !== undefined && isDescendantOfFreeSprite(cmd.toParent, cmd.name))) {
    console.error(`spriteMove: cannot move node "${cmd.name}" under itself or its descendants`);
    return;
  }

  node.parent = cmd.toParent;
  if (cmd.zIndex !== undefined) {
    node.zIndex = cmd.zIndex;
  }
};

export const handleSpriteTransEffect: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spriteTransEffect') return;

  const effect = toBuiltinTransitionEffect(cmd);

  if (cmd.name === undefined) {
    gameState.freeSprite.defaultTransitionEffect = effect;
    return;
  }

  const node = findFreeSpriteNode(cmd.name);
  if (!node) {
    console.warn(`spriteTransEffect: node "${cmd.name}" not found`);
    return;
  }

  node.transitionEffect = effect;
};

export const handleSpriteTransEffectReset: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spriteTransEffectReset') return;

  if (cmd.name === undefined) {
    gameState.freeSprite.defaultTransitionEffect = { type: 'builtin', name: 'crossfade' };
    return;
  }

  const node = findFreeSpriteNode(cmd.name);
  if (!node) {
    console.warn(`spriteTransEffectReset: node "${cmd.name}" not found`);
    return;
  }

  node.transitionEffect = undefined;
};

// ---------------------------------------------------------------------------
// Model command handlers (Live2D / Spine)
// ---------------------------------------------------------------------------

/** Monotonic counter for one-shot model requests; never saved. */
let modelRequestSeq = 0;

/** Transform fields shared by both model families. */
interface ModelTransformPatch {
  x?: number;
  y?: number;
  scale?: number;
  fitHeight?: number;
  pivot?: Tuple2;
  rotation?: number;
  opacity?: number;
  visible?: boolean;
  tint?: string;
  zIndex?: number;
  fadeTime?: number;
}

function applyModelTransform(node: Live2dNode | SpineNode, patch: ModelTransformPatch) {
  if (patch.x !== undefined) node.x = patch.x;
  if (patch.y !== undefined) node.y = patch.y;
  if (patch.scale !== undefined) node.scale = patch.scale;
  // A zero fit height is how a script turns the automatic fit scale back off.
  if (patch.fitHeight !== undefined) node.fitHeight = patch.fitHeight > 0 ? patch.fitHeight : undefined;
  if (patch.pivot !== undefined) node.pivot = patch.pivot;
  if (patch.rotation !== undefined) node.rotation = patch.rotation;
  if (patch.opacity !== undefined) node.opacity = patch.opacity;
  if (patch.visible !== undefined) node.visible = patch.visible;
  if (patch.tint !== undefined) node.tint = patch.tint;
  if (patch.zIndex !== undefined) node.zIndex = patch.zIndex;
  if (patch.fadeTime !== undefined) node.fadeTime = patch.fadeTime;
}

function getDefaultLive2dNode(name: string, src: string): Live2dNode {
  return {
    name,
    src,
    presence: 'entering',
    x: 0,
    y: 0,
    scale: 1,
    fitHeight: undefined,
    pivot: [0.5, 1],
    rotation: 0,
    opacity: 1,
    visible: false,
    tint: undefined,
    zIndex: 0,
    order: gameState.live2d.nextOrder++,
    fadeTime: 500,
    options: {
      physics: true,
      pose: true,
      blink: true,
      breath: true,
      look: false,
      idle: true,
      hitTest: false,
    },
    expression: '',
    parameters: {},
    parts: {},
    motion: undefined,
  };
}

function getDefaultSpineNode(name: string, src: string): SpineNode {
  return {
    name,
    src,
    atlas: '',
    skin: '',
    timeScale: 1,
    paused: false,
    physics: 'update',
    hitArea: false,
    presence: 'entering',
    x: 0,
    y: 0,
    scale: 1,
    fitHeight: undefined,
    pivot: [0.5, 1],
    rotation: 0,
    opacity: 1,
    visible: false,
    tint: undefined,
    zIndex: 0,
    order: gameState.spine.nextOrder++,
    fadeTime: 500,
    requests: [],
  };
}

/** Newly added models start hidden so the actor can fade them in. */
function markModelPresence(node: Live2dNode | SpineNode, targetVisible: boolean) {
  if (targetVisible) {
    node.visible = false;
    node.presence = 'entering';
  } else {
    node.visible = false;
    node.presence = 'present';
  }
}

function patchLive2dOptions(node: Live2dNode, cmd: { [K in keyof Live2dOptions]?: Live2dOptions[K] }) {
  if (cmd.physics !== undefined) node.options.physics = cmd.physics;
  if (cmd.pose !== undefined) node.options.pose = cmd.pose;
  if (cmd.blink !== undefined) node.options.blink = cmd.blink;
  if (cmd.breath !== undefined) node.options.breath = cmd.breath;
  if (cmd.look !== undefined) node.options.look = cmd.look;
  if (cmd.idle !== undefined) node.options.idle = cmd.idle;
  if (cmd.hitTest !== undefined) node.options.hitTest = cmd.hitTest;
}

/** Add a Live2D model or update it when the name already exists. */
export const handleLive2d: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'live2d') return;

  const existing = gameState.live2d.nodes[cmd.name];
  if (existing) {
    const wasLeaving = existing.presence === 'leaving';
    applyModelTransform(existing, cmd);
    patchLive2dOptions(existing, cmd);
    if (cmd.src !== undefined && existing.src !== cmd.src) {
      existing.src = cmd.src;
      // Expression, parameters and parts belong to the old model.
      existing.expression = '';
      existing.parameters = {};
      existing.parts = {};
      existing.motion = undefined;
    }

    // Re-showing a model that is fading out cancels the exit.
    if (cmd.visible === true || (wasLeaving && cmd.visible !== false)) {
      existing.visible = true;
      existing.presence = 'present';
    }
  } else {
    if (cmd.src === undefined) {
      console.warn(`live2d: model "${cmd.name}" does not exist and has no src`);
      return;
    }

    const node = getDefaultLive2dNode(cmd.name, cmd.src);
    applyModelTransform(node, cmd);
    patchLive2dOptions(node, cmd);
    markModelPresence(node, cmd.visible ?? true);
    gameState.live2d.nodes[cmd.name] = node;
  }

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Queue a one-shot motion. */
export const handleLive2dMotion: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'live2dMotion') return;

  const node = gameState.live2d.nodes[cmd.name];
  if (!node) {
    console.warn(`live2dMotion: model "${cmd.name}" not found`);
    return;
  }

  node.motion = {
    group: cmd.group,
    index: cmd.index,
    priority: cmd.priority,
    fadeIn: cmd.fadeIn,
    fadeOut: cmd.fadeOut,
    loop: cmd.loop,
    seq: ++modelRequestSeq,
  };
};

export const handleLive2dExpression: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'live2dExpression') return;

  const node = gameState.live2d.nodes[cmd.name];
  if (!node) {
    console.warn(`live2dExpression: model "${cmd.name}" not found`);
    return;
  }

  node.expression = cmd.expression;
};

export const handleLive2dParam: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'live2dParam') return;

  const node = gameState.live2d.nodes[cmd.name];
  if (!node) {
    console.warn(`live2dParam: model "${cmd.name}" not found`);
    return;
  }

  node.parameters[cmd.id] = cmd.value;
};

export const handleLive2dParamReset: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'live2dParamReset') return;

  const node = gameState.live2d.nodes[cmd.name];
  if (!node) {
    console.warn(`live2dParamReset: model "${cmd.name}" not found`);
    return;
  }

  node.parameters = {};
};

export const handleLive2dPart: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'live2dPart') return;

  const node = gameState.live2d.nodes[cmd.name];
  if (!node) {
    console.warn(`live2dPart: model "${cmd.name}" not found`);
    return;
  }

  node.parts[cmd.part] = cmd.opacity;
};

export const handleLive2dRemove: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'live2dRemove') return;

  const node = gameState.live2d.nodes[cmd.name];
  if (!node) {
    console.warn(`live2dRemove: model "${cmd.name}" not found`);
    return;
  }

  node.fadeTime = cmd.fadeTime;
  node.visible = false;
  node.presence = 'leaving';

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

export const handleLive2dClear: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'live2dClear') return;

  for (const node of Object.values(gameState.live2d.nodes)) {
    node.fadeTime = cmd.fadeTime;
    node.visible = false;
    node.presence = 'leaving';
  }

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

/** Add a Spine model or update it when the name already exists. */
export const handleSpine: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'spine') return;

  const existing = gameState.spine.nodes[cmd.name];
  if (existing) {
    const wasLeaving = existing.presence === 'leaving';
    const modelChanged =
      (cmd.src !== undefined && existing.src !== cmd.src) ||
      (cmd.atlas !== undefined && existing.atlas !== cmd.atlas);
    applyModelTransform(existing, cmd);
    if (cmd.atlas !== undefined) existing.atlas = cmd.atlas;
    if (cmd.skin !== undefined) existing.skin = cmd.skin;
    if (cmd.timeScale !== undefined) existing.timeScale = cmd.timeScale;
    if (cmd.paused !== undefined) existing.paused = cmd.paused;
    if (cmd.physics !== undefined) existing.physics = cmd.physics;
    if (cmd.hitArea !== undefined) existing.hitArea = cmd.hitArea;

    if (cmd.src !== undefined && existing.src !== cmd.src) {
      existing.src = cmd.src;
    }
    if (modelChanged) {
      existing.requests = [];
    }

    // Re-showing a model that is fading out cancels the exit.
    if (cmd.visible === true || (wasLeaving && cmd.visible !== false)) {
      existing.visible = true;
      existing.presence = 'present';
    }
  } else {
    if (cmd.src === undefined) {
      console.warn(`spine: model "${cmd.name}" does not exist and has no src`);
      return;
    }

    const node = getDefaultSpineNode(cmd.name, cmd.src);
    applyModelTransform(node, cmd);
    if (cmd.atlas !== undefined) node.atlas = cmd.atlas;
    if (cmd.skin !== undefined) node.skin = cmd.skin;
    if (cmd.timeScale !== undefined) node.timeScale = cmd.timeScale;
    if (cmd.paused !== undefined) node.paused = cmd.paused;
    if (cmd.physics !== undefined) node.physics = cmd.physics;
    if (cmd.hitArea !== undefined) node.hitArea = cmd.hitArea;
    markModelPresence(node, cmd.visible ?? true);
    gameState.spine.nodes[cmd.name] = node;
  }

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

function requireSpineNode(command: string, name: string): SpineNode | undefined {
  const node = gameState.spine.nodes[name];
  if (!node) {
    console.warn(`${command}: model "${name}" not found`);
  }

  return node;
}

export const handleSpineAnimation: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spineAnimation') return;

  const node = requireSpineNode('spineAnimation', cmd.name);
  if (!node) return;

  node.requests.push({
    kind: 'animation',
    track: cmd.track,
    animation: cmd.animation,
    loop: cmd.loop,
    mix: cmd.mix,
    delay: cmd.delay,
    time: cmd.time,
    mode: 'replace',
    seq: ++modelRequestSeq,
  });
};

export const handleSpineQueue: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spineQueue') return;

  const node = requireSpineNode('spineQueue', cmd.name);
  if (!node) return;

  node.requests.push({
    kind: 'animation',
    track: cmd.track,
    animation: cmd.animation,
    loop: cmd.loop,
    mix: cmd.mix,
    delay: cmd.delay,
    time: cmd.time,
    mode: 'queue',
    seq: ++modelRequestSeq,
  });
};

export const handleSpineClearTracks: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spineClearTracks') return;

  const node = requireSpineNode('spineClearTracks', cmd.name);
  if (!node) return;

  node.requests.push({ kind: 'clearTracks', mix: cmd.mix, seq: ++modelRequestSeq });
};

export const handleSpineSkin: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spineSkin') return;

  const node = requireSpineNode('spineSkin', cmd.name);
  if (!node) return;

  node.skin = cmd.skin;
};

export const handleSpineAttachment: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spineAttachment') return;

  const node = requireSpineNode('spineAttachment', cmd.name);
  if (!node) return;

  node.requests.push({ kind: 'attachment', slot: cmd.slot, attachment: cmd.attachment, seq: ++modelRequestSeq });
};

export const handleSpinePause: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spinePause') return;

  const node = requireSpineNode('spinePause', cmd.name);
  if (!node) return;

  if (cmd.paused !== undefined) node.paused = cmd.paused;
  if (cmd.timeScale !== undefined) node.timeScale = cmd.timeScale;
};

export const handleSpineReset: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'spineReset') return;

  const node = requireSpineNode('spineReset', cmd.name);
  if (!node) return;

  node.requests.push({ kind: 'reset', setupPose: cmd.setupPose, physics: cmd.physics, seq: ++modelRequestSeq });
};

export const handleSpineRemove: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'spineRemove') return;

  const node = requireSpineNode('spineRemove', cmd.name);
  if (!node) return;

  node.fadeTime = cmd.fadeTime;
  node.visible = false;
  node.presence = 'leaving';

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

export const handleSpineClear: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'spineClear') return;

  for (const node of Object.values(gameState.spine.nodes)) {
    node.fadeTime = cmd.fadeTime;
    node.visible = false;
    node.presence = 'leaving';
  }

  if (!cmd.noWait) {
    control.setWaiting(cmd.fadeTime, cmd.skippable);
  }
};

// ---------------------------------------------------------------------------
// Flow control command handlers
// ---------------------------------------------------------------------------

/** Timed wait. */
export const handleWait: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'wait') return;
  control.setWaiting(cmd.time, cmd.skippable || false);
};

/** Wait for user click. */
export const handleWaitClick: CommandHandler<ScenarioCommandSchemaType> = (_cmd, control) => {
  control.hold();
};

// ---------------------------------------------------------------------------
// Steam achievement command handlers
// ---------------------------------------------------------------------------

/** Unlock a Steam achievement and submit the updated state. */
export const handleAchievementSet: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'achievementSet' || getSeekingType() === 'warp') return;
  executePluginCommand('steam', { subCommand: 'achievementSet', name: cmd.name });
};

/** Clear a Steam achievement and submit the updated state. */
export const handleAchievementClear: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'achievementClear' || getSeekingType() === 'warp') return;
  executePluginCommand('steam', { subCommand: 'achievementClear', name: cmd.name });
};

/** Clear all Steam achievements and submit the updated state. */
export const handleAchievementClearAll: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'achievementClearAll' || getSeekingType() === 'warp') return;
  executePluginCommand('steam', { subCommand: 'achievementClearAll' });
};

/** Query a Steam achievement and save the result to a scenario local variable. */
export const handleAchievementGet: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'achievementGet' || getSeekingType() === 'warp') return;
  const achieved = executePluginCommand('steam', { subCommand: 'achievementGet', name: cmd.name });
  setLocalVariable(cmd.saveTo, achieved);
};

/** Show Steam achievement progress without storing it. */
export const handleAchievementIndicateProgress: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'achievementIndicateProgress' || getSeekingType() === 'warp') return;
  executePluginCommand('steam', {
    subCommand: 'achievementIndicateProgress',
    name: cmd.name,
    current: cmd.current,
    max: cmd.max,
  });
};

// ---------------------------------------------------------------------------
// Misc command handlers
// ---------------------------------------------------------------------------

/** Leave the stage — navigate away. */
export const handleLeaveStage: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'leaveStage') return;

  if (getSeekingType() === 'warp') {
    return;
  }

  getNavigator().navigate(cmd.gotoPage as GamePage);
  resetGameState();
  control.unskippable(); // Must be before hold() — prevents skip from advancing after navigation
  control.hold(); // Navigation away — do not advance
};

/** Set story title metadata. */
export const handleTitle: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'title') return;
  gameState.story.title = cmd.text;
  // auto-advance
};

// ---------------------------------------------------------------------------
// Selection command handlers
// ---------------------------------------------------------------------------

/** Add a selection option to the pending list. */
export const handleOptionAdd: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'optionAdd') return;
  gameState.selection.options.push({ text: cmd.text, value: cmd.value });
  // auto-advance
};

/** Show all pending selection options and wait for the player to choose. */
export const handleOptionShow: CommandHandler<ScenarioCommandSchemaType> = (cmd, control) => {
  if (cmd.command !== 'optionShow') return;

  if (getSeekingType() === 'warp') {
    gameState.selection.visible = false;
    gameState.selection.options.length = 0;
    gameState.selection.saveTo = undefined;
    return;
  }

  gameState.selection.saveTo = cmd.saveTo;
  // uncomment this if you want the textbox to hide during selection
  // gameState.textbox.visible = false;
  gameState.selection.visible = true;
  recordBacklog(control, {
    kind: 'selection',
    options: gameState.selection.options.map((option) => option.text),
  });
  control.unskippable(); // Must be before hold() — prevents skip from bypassing the selection
  control.hold();
};

/** Clear all pending selection options without showing them. */
export const handleOptionClear: CommandHandler<ScenarioCommandSchemaType> = (cmd, _control) => {
  if (cmd.command !== 'optionClear') return;
  gameState.selection.options.length = 0;
  gameState.selection.saveTo = undefined;
  // auto-advance
};

// ---------------------------------------------------------------------------
// Text line handler
// ---------------------------------------------------------------------------

/** Process a text line from the scenario engine. */
export const handleTextLine: TextLineHandler = (e, control) => {
  const { speaker, voice, avatarName } = parseTextLeading(e.leading);

  if (voice) {
    handleVoice(
      {
        command: 'voice',
        src: voice.includes('.') ? `voice/${voice}` : `voice/${voice}.opus`,
        name: speaker,
        volume: 1,
        waitForEnd: false,
      },
      control,
    );
  }

  gameState.character.currentSpeaker = speaker || undefined;
  const textbox = gameState.textbox;

  if (textbox.mode === 'adv' && textbox.shouldClear && textbox.shouldAddNewline) {
    textbox.entries.length = 0;
  }

  const text = e.text ?? '';
  const currentEntry = textbox.entries[textbox.entries.length - 1];
  if (!textbox.shouldAddNewline && currentEntry) {
    currentEntry.text += text;
  } else {
    textbox.entries.push({ name: speaker, text, avatarName });
  }

  textbox.shouldClear = !e.tailing?.includes('+');
  textbox.shouldAddNewline = !e.tailing?.includes('&');

  recordBacklog(control, {
    kind: 'text',
    speaker,
    voice,
    text: e.text || '',
  });

  if (e.tailing?.includes('!')) {
    // Tailing `!` means auto-advance immediately
    control.nextLine();
  } else {
    // Normal line: hold for user click
    control.hold();
  }
};
