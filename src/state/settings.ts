import {
  executePluginCommand,
  setDefaultAutoTailMs,
  setPermanentVariable,
  setSkipReadOnly,
} from '@momoyu-ink/kit';
import debounce from 'lodash.debounce';
import { proxy, snapshot, subscribe } from 'valtio';
import { subscribeKey } from 'valtio/utils';
import type { DisplaySettings } from '../data/ui';
import {
  BGM_AUDIO_CHANNEL,
  SFX_AUDIO_CHANNEL,
  SOUND_AUDIO_CHANNEL_WILDCARD,
  VOICE_AUDIO_CHANNEL_WILDCARD,
} from '../lib/audioChannels';

export interface SettingsData {
  display?: DisplaySettings;
  volume_bgm: number;
  volume_se: number;
  volume_voice: number;
  text_speed: number;
  auto_interval: number;
  skip_voice: boolean;
  /** Skip only lines that were already read. */
  skip_read_only: boolean;
}

type StoredSettings = Omit<Partial<SettingsData>, 'display'> & {
  display?: DisplaySettings | 'fullscreen' | '1080' | '720';
};

const stored = executePluginCommand('scenario', {
  subCommand: 'getPermanentVariable',
  key: 'settings',
}) as StoredSettings | Map<string, unknown> | null;

const { display: storedDisplay, ...storedSettings } = (
  stored instanceof Map ? Object.fromEntries(stored) : (stored ?? {})
) as StoredSettings;
const savedDisplay: DisplaySettings | undefined =
  storedDisplay === 'fullscreen'
    ? { mode: 'fullscreen' }
    : storedDisplay === '1080'
      ? { mode: 'windowed', width: 1920, height: 1080 }
      : storedDisplay === '720'
        ? { mode: 'windowed', width: 1280, height: 720 }
        : storedDisplay;

const _settings: SettingsData = {
  volume_bgm: 1,
  volume_se: 0.5,
  volume_voice: 1,
  text_speed: 1,
  auto_interval: 0.8,
  skip_voice: false,
  skip_read_only: true,
  ...storedSettings,
};

// The read-only switch was added after existing settings were saved, so those
// saves have no value for it. Read-only skipping is the default.
if (typeof _settings.skip_read_only !== 'boolean') {
  _settings.skip_read_only = true;
}

if (savedDisplay) {
  _settings.display = savedDisplay;
  applyDisplaySettings(savedDisplay);
}

// create proxy state
export const settingsState = proxy<SettingsData>(_settings);

setSkipReadOnly(settingsState.skip_read_only);

setDefaultAutoTailMs(Number.isFinite(settingsState.auto_interval) ? settingsState.auto_interval * 1000 : 0);

// Keep framework-managed audio channel names aligned with the engine wildcard
// matcher so settings changes apply to both base channels and derived channels.
executePluginCommand('audio', {
  subCommand: 'setGlobalVolume',
  name: BGM_AUDIO_CHANNEL,
  volume: settingsState.volume_bgm,
});
executePluginCommand('audio', {
  subCommand: 'setGlobalVolume',
  name: SFX_AUDIO_CHANNEL,
  volume: settingsState.volume_se,
});
executePluginCommand('audio', {
  subCommand: 'setGlobalVolume',
  name: SOUND_AUDIO_CHANNEL_WILDCARD,
  volume: settingsState.volume_se,
});
executePluginCommand('audio', {
  subCommand: 'setGlobalVolume',
  name: VOICE_AUDIO_CHANNEL_WILDCARD,
  volume: settingsState.volume_voice,
});

// subscribe to changes and save to permanent variables
const saveSettings = debounce(() => {
  setPermanentVariable('settings', snapshot(settingsState));
}, 300);
subscribe(settingsState, () => {
  saveSettings();
});

// subscribe to display changes and apply
subscribeKey(settingsState, 'display', (display) => {
  if (display) {
    applyDisplaySettings(display);
  }
});

subscribeKey(settingsState, 'auto_interval', (autoInterval) => {
  setDefaultAutoTailMs(Number.isFinite(autoInterval) ? autoInterval * 1000 : 0);
});

subscribeKey(settingsState, 'skip_read_only', (value) => {
  setSkipReadOnly(value);
});

subscribeKey(settingsState, 'volume_bgm', (volume) => {
  executePluginCommand('audio', {
    subCommand: 'setGlobalVolume',
    name: BGM_AUDIO_CHANNEL,
    volume,
  });
});

subscribeKey(settingsState, 'volume_se', (volume) => {
  executePluginCommand('audio', {
    subCommand: 'setGlobalVolume',
    name: SFX_AUDIO_CHANNEL,
    volume,
  });
  executePluginCommand('audio', {
    subCommand: 'setGlobalVolume',
    name: SOUND_AUDIO_CHANNEL_WILDCARD,
    volume,
  });
});

subscribeKey(settingsState, 'volume_voice', (volume) => {
  executePluginCommand('audio', {
    subCommand: 'setGlobalVolume',
    name: VOICE_AUDIO_CHANNEL_WILDCARD,
    volume,
  });
});

function applyDisplaySettings(display: DisplaySettings) {
  executePluginCommand('system', {
    subCommand: 'setWindowState',
    state: display.mode === 'fullscreen' ? 'fullscreen' : 'idle',
  });
  if (display.mode === 'windowed') {
    executePluginCommand('system', {
      subCommand: 'setWindowSize',
      width: display.width,
      height: display.height,
    });
  }
}
