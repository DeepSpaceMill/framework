import {
  useScenario,
  nextLine,
  useNavigation,
  useNavigationParams,
  addEventListener,
  KeyboardEvent,
  StageContextProvider,
  executePluginCommand,
  WheelEvent,
} from '@momoyu-ink/kit';
import { useCallback, useEffect, useMemo } from 'react';
import {
  handleText,
  handleTextClear,
  handleTextBox,
  handleTextBoxReset,
  handleTextBoxShow,
  handleTextBoxHide,
  handleAvatar,
  handleAvatarFor,
  handleBgm,
  handleBgmStop,
  handleSfx,
  handleSfxStop,
  handleVoice,
  handleVoiceStop,
  handleSound,
  handleSoundStop,
  handleBg,
  handleBgTint,
  handleCamera,
  handleTransPrepare,
  handleTransPerform,
  handleBgTransEffect,
  handleCharTransEffect,
  handleCharEnter,
  handleCharAction,
  handleCharLeave,
  handleCharClear,
  handleCharName,
  handleWait,
  handleWaitClick,
  handleAchievementSet,
  handleAchievementClear,
  handleAchievementClearAll,
  handleAchievementGet,
  handleAchievementIndicateProgress,
  handleLeaveStage,
  handleTitle,
  handleTextLine,
  handleCharPreset,
  handleCharAutoTint,
  handleOptionAdd,
  handleOptionShow,
  handleOptionClear,
  handleVideo,
  handleSprite,
  handleSpriteChange,
  handleSpriteRemove,
  handleSpriteMove,
  handleSpriteTransEffect,
  handleSpriteTransEffectReset,
  handleLive2d,
  handleLive2dMotion,
  handleLive2dExpression,
  handleLive2dParam,
  handleLive2dParamReset,
  handleLive2dPart,
  handleLive2dRemove,
  handleLive2dClear,
  handleSpine,
  handleSpineAnimation,
  handleSpineQueue,
  handleSpineClearTracks,
  handleSpineSkin,
  handleSpineAttachment,
  handleSpinePause,
  handleSpineReset,
  handleSpineRemove,
  handleSpineClear,
} from '../commands/handlers';
import { uiActions } from '../state/ui';
import { gameState } from '../state/game';
import { settingsState } from '../state/settings';
import { BackgroundActor } from '../actors/background';
import { CameraActor, BackgroundPlane, CharacterPlane } from '../actors/camera';
import { CharacterActor } from '../actors/character';
import { Live2dActor } from '../actors/live2d';
import { SpineActor } from '../actors/spine';
import { SelectionActor } from '../actors/selection';
import { TextBoxActor, TextBoxButton } from '../actors/textbox';
import { BGMActor } from '../actors/bgm';
import { VoiceActor } from '../actors/voice';
import { SfxActor } from '../actors/sfx';
import { SoundActor } from '../actors/sound';
import { VideoActor } from '../actors/video';
import { FreeSpriteActor } from '../actors/freeSprite';
import { ScenarioCommandSchema } from '../commands/commands';
import { SceneTransitionBoundary } from '../components/sceneTransitionBoundary';
import { useSaveLoad } from '../hooks/useSaveLoad';
import { getStageSingleton, type StageInstance } from '../lib/stageSingleton';

function registerStageHandlers(stage: StageInstance): Array<() => void> {
  return [
    stage.registerCommandSchema(ScenarioCommandSchema),
    stage.registerCommand('text', handleText),
    stage.registerCommand('textClear', handleTextClear),
    stage.registerCommand('textBox', handleTextBox),
    stage.registerCommand('textBoxReset', handleTextBoxReset),
    stage.registerCommand('textBoxShow', handleTextBoxShow),
    stage.registerCommand('textBoxHide', handleTextBoxHide),
    stage.registerCommand('avatar', handleAvatar),
    stage.registerCommand('avatarFor', handleAvatarFor),
    stage.registerCommand('bgm', handleBgm),
    stage.registerCommand('bgmStop', handleBgmStop),
    stage.registerCommand('sfx', handleSfx),
    stage.registerCommand('sfxStop', handleSfxStop),
    stage.registerCommand('voice', handleVoice),
    stage.registerCommand('voiceStop', handleVoiceStop),
    stage.registerCommand('sound', handleSound),
    stage.registerCommand('soundStop', handleSoundStop),
    stage.registerCommand('bg', handleBg),
    stage.registerCommand('bgTint', handleBgTint),
    stage.registerCommand('camera', handleCamera),
    stage.registerCommand('transPrepare', handleTransPrepare),
    stage.registerCommand('transPerform', handleTransPerform),
    stage.registerCommand('bgTransEffect', handleBgTransEffect),
    stage.registerCommand('charTransEffect', handleCharTransEffect),
    stage.registerCommand('charEnter', handleCharEnter),
    stage.registerCommand('charAction', handleCharAction),
    stage.registerCommand('charLeave', handleCharLeave),
    stage.registerCommand('charClear', handleCharClear),
    stage.registerCommand('charName', handleCharName),
    stage.registerCommand('charPreset', handleCharPreset),
    stage.registerCommand('charAutoTint', handleCharAutoTint),
    stage.registerCommand('wait', handleWait),
    stage.registerCommand('waitClick', handleWaitClick),
    stage.registerCommand('achievementSet', handleAchievementSet),
    stage.registerCommand('achievementClear', handleAchievementClear),
    stage.registerCommand('achievementClearAll', handleAchievementClearAll),
    stage.registerCommand('achievementGet', handleAchievementGet),
    stage.registerCommand('achievementIndicateProgress', handleAchievementIndicateProgress),
    stage.registerCommand('leaveStage', handleLeaveStage),
    stage.registerCommand('title', handleTitle),
    stage.registerCommand('optionAdd', handleOptionAdd),
    stage.registerCommand('optionShow', handleOptionShow),
    stage.registerCommand('optionClear', handleOptionClear),
    stage.registerCommand('video', handleVideo),
    stage.registerCommand('sprite', handleSprite),
    stage.registerCommand('spriteChange', handleSpriteChange),
    stage.registerCommand('spriteRemove', handleSpriteRemove),
    stage.registerCommand('spriteMove', handleSpriteMove),
    stage.registerCommand('spriteTransEffect', handleSpriteTransEffect),
    stage.registerCommand('spriteTransEffectReset', handleSpriteTransEffectReset),
    stage.registerCommand('live2d', handleLive2d),
    stage.registerCommand('live2dMotion', handleLive2dMotion),
    stage.registerCommand('live2dExpression', handleLive2dExpression),
    stage.registerCommand('live2dParam', handleLive2dParam),
    stage.registerCommand('live2dParamReset', handleLive2dParamReset),
    stage.registerCommand('live2dPart', handleLive2dPart),
    stage.registerCommand('live2dRemove', handleLive2dRemove),
    stage.registerCommand('live2dClear', handleLive2dClear),
    stage.registerCommand('spine', handleSpine),
    stage.registerCommand('spineAnimation', handleSpineAnimation),
    stage.registerCommand('spineQueue', handleSpineQueue),
    stage.registerCommand('spineClearTracks', handleSpineClearTracks),
    stage.registerCommand('spineSkin', handleSpineSkin),
    stage.registerCommand('spineAttachment', handleSpineAttachment),
    stage.registerCommand('spinePause', handleSpinePause),
    stage.registerCommand('spineReset', handleSpineReset),
    stage.registerCommand('spineRemove', handleSpineRemove),
    stage.registerCommand('spineClear', handleSpineClear),
    stage.registerTextLine(handleTextLine),
  ];
}

const stage = getStageSingleton();

function stopVoiceOnPageAdvance() {
  if (!settingsState.skip_voice || !gameState.voice.src) {
    return;
  }

  try {
    void executePluginCommand('audio', {
      subCommand: 'release',
      name: gameState.voice.channel,
      fadeTime: 0,
    });
  } catch {
    // no-op
  }
}

// Define the params interface for Stage page
interface StageParams {
  story: string;
  entry: string;
  isNewGame: boolean;
}

export function Stage() {
  const params = useNavigationParams<StageParams>();
  const navigation = useNavigation();

  const story = params?.story ?? 'start';
  const entry = params?.entry ?? 'entry';
  const isNewGame = params?.isNewGame ?? true;

  useEffect(() => {
    const unregisters = registerStageHandlers(stage);

    return () => {
      for (const unregister of unregisters) {
        unregister();
      }
    };
  }, []);

  const stories = useMemo(() => [story], [story]);
  useScenario(stories, story, entry, isNewGame);

  // Initialize save/load functionality
  const { saveToSlot, loadFromSlot, checkAutoSaveExists } = useSaveLoad();

  const handleClick = useCallback(() => {
    if (stage.isAutoing()) {
      stage.stopAuto();
    }

    if (navigation.getOverlayStack().length > 0) return;
    // Fullscreen video swallows clicks: VideoActor's interrupt callback
    // either ignores them (skippable=false) or pops a confirm dialog.
    if (gameState.video.visible) {
      stage.tryInterrupt();
      return;
    }
    // Don't advance story while waiting for player to select a choice
    if (gameState.selection.visible) return;
    if (!gameState.textbox.visible && gameState.textbox.hideReason === 'manual') {
      gameState.textbox.hideReason = undefined;
      gameState.textbox.visible = true;
      return;
    }
    // Try interrupt callbacks first; if none consumed, advance
    if (!stage.tryInterrupt()) {
      stopVoiceOnPageAdvance();
      void nextLine();
    }
  }, [navigation]);

  useEffect(() => {
    const stopSkipOnInput = () => {
      if (stage.isSkipping()) stage.stopSkip();
    };
    const c1 = addEventListener('mousedown', stopSkipOnInput);
    const c2 = addEventListener('touchstart', stopSkipOnInput);
    return () => {
      c1();
      c2();
    };
  }, []);

  const handleButtonClick = async (button: TextBoxButton) => {
    // While a fullscreen video is playing, swallow textbox button input.
    if (gameState.video.visible) return;
    try {
      if (button !== TextBoxButton.AUTO && stage.isAutoing()) {
        stage.stopAuto();
      }

      switch (button) {
        case TextBoxButton.QSAVE:
          await executePluginCommand('system', {
            subCommand: 'takeSnapshot',
            width: 226,
            height: 127,
          });
          await saveToSlot('auto-save');
          uiActions.notify('快速保存成功');
          break;
        case TextBoxButton.QLOAD: {
          // Check if auto-save exists in engine
          const autoSaveExists = await checkAutoSaveExists();
          if (autoSaveExists) {
            const success = await loadFromSlot('auto-save');
            if (success) {
              uiActions.notify('快速读档成功');
            } else {
              uiActions.notify('快速读档失败');
            }
          } else {
            uiActions.notify('没有可读取的存档');
          }
          break;
        }
        case TextBoxButton.SAVE:
          await executePluginCommand('system', {
            subCommand: 'takeSnapshot',
            width: 226,
            height: 127,
          });
          navigation.pushOverlay('saveload', { type: 'save' });
          break;
        case TextBoxButton.LOAD: {
          navigation.pushOverlay('saveload', { type: 'load' });
          break;
        }
        case TextBoxButton.AUTO:
          if (stage.isSkipping()) {
            stage.stopSkip();
          }

          if (stage.isAutoing()) {
            stage.stopAuto();
          } else {
            stage.startAuto();
          }
          break;
        case TextBoxButton.SKIP:
          stage.startSkip();
          break;
        case TextBoxButton.LOG:
          navigation.pushOverlay('backlog');
          break;
        case TextBoxButton.MENU:
          navigation.pushOverlay('menu');
          break;
        default:
          console.warn(`Unknown button: ${button}`);
      }
    } catch (error) {
      console.error('操作失败:', error);
      uiActions.notify('遇到问题，这是一个 BUG');
    }
  };

  useEffect(() => {
    return addEventListener('keydown', (e: KeyboardEvent) => {
      // While a fullscreen video is playing, only Enter/Space go through
      // (handled via handleClick -> tryInterrupt). Block everything else,
      // including Escape (textbox toggle) and Ctrl (skip).
      if (gameState.video.visible) {
        if (e.key === 'Enter' || e.key === ' ') {
          handleClick();
        }
        return;
      }
      if (stage.isSkipping() && !e.repeat && e.key !== 'Control') {
        stage.stopSkip();
      } else if (e.key === 'Control' && !e.repeat) {
        if (stage.isAutoing()) {
          stage.stopAuto();
        }

        stage.startSkip();
      } else if (e.key === 'Enter' || e.key === ' ') {
        handleClick();
      } else if (e.key === 'Escape') {
        gameState.textbox.visible = !gameState.textbox.visible;
      }
    });
  }, [handleClick]);

  // Stop skip on Ctrl release
  useEffect(() => {
    return addEventListener('keyup', (e: KeyboardEvent) => {
      if (e.key === 'Control') {
        stage.stopSkip();
      }
    });
  }, []);

  // Stop skip on window blur (e.g. Alt+Tab)
  useEffect(() => {
    return addEventListener('blur', () => {
      stage.stopAuto();
      stage.stopSkip();
    });
  }, []);

  // Clean up skip state on Stage unmount (singleton persists across navigations)
  useEffect(() => {
    return () => {
      stage.stopAuto();
      stage.stopSkip();
    };
  }, []);

  useEffect(() => {
    // Story advance listens to click only: a touch tap reaches it as the mouse
    // compatibility click the engine synthesizes, so listening to touchend as well
    // would advance twice per tap.
    return addEventListener('click', handleClick);
  }, [handleClick]);

  useEffect(() => {
    return addEventListener('wheel', (event: WheelEvent) => {
      if (event.deltaY <= 0) return;
      if (navigation.getCurrentPage() !== 'stage') return;
      if (navigation.getOverlayStack().length > 0) return;
      // Block backlog opening while a fullscreen video is playing.
      if (gameState.video.visible) return;
      if (stage.isAutoing()) {
        stage.stopAuto();
      }
      navigation.pushOverlay('backlog');
    });
  }, [navigation]);

  return (
    <StageContextProvider stage={stage}>
      <SceneTransitionBoundary>
        <CameraActor>
          <BackgroundPlane>
            <BackgroundActor />
          </BackgroundPlane>
          <CharacterPlane>
            <CharacterActor />
            <Live2dActor />
            <SpineActor />
          </CharacterPlane>
        </CameraActor>
        <FreeSpriteActor />
      </SceneTransitionBoundary>
      <TextBoxActor onButtonClick={handleButtonClick} />
      <BGMActor />
      <VoiceActor />
      <SfxActor />
      <SoundActor />
      <SelectionActor />
      {/* Fullscreen video sits on top of everything else. */}
      <VideoActor />
    </StageContextProvider>
  );
}
