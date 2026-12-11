import {
  animated,
  Button,
  type Node,
  useNavigation,
  useSoundEffect,
  useTransition,
  useUiData,
} from '@momoyu-ink/kit';
import { useRef, useState } from 'react';
import { useSnapshot } from 'valtio';
import { Checkbox } from '../components/checkbox';
import { Select } from '../components/select';
import { Slider } from '../components/slider';
import { settingsState } from '../state/settings';

const SLIDER_KEYS = ['volume_bgm', 'volume_se', 'volume_voice', 'text_speed', 'auto_interval'] as const;
const CHECKBOX_KEYS = ['skip_voice', 'skip_read_only'] as const;
const PANEL_TRANSITION = {
  from: {
    opacity: 0,
    scale: 0.985,
    offsetY: 16,
  },
  enter: {
    opacity: 1,
    scale: 1,
    offsetY: 0,
  },
  leave: {
    opacity: 0,
    scale: 0.985,
    offsetY: 16,
  },
  config: {
    tension: 280,
    friction: 24,
  },
};

export function Settings() {
  const navigation = useNavigation();
  const ui = useUiData('settings');
  const settings = useSnapshot(settingsState);
  const currentDisplay = settings.display;
  const selectedDisplayIndex = ui.displayOptions.findIndex(({ display }) =>
    display.mode === 'fullscreen'
      ? currentDisplay?.mode === 'fullscreen'
      : currentDisplay?.mode === 'windowed' &&
        display.width === currentDisplay.width &&
        display.height === currentDisplay.height,
  );
  const previewText = ui.preview.content.text;
  const textWindowRef = useRef<Node>(null);
  const textWindowReplayRef = useRef<number | undefined>(undefined);
  const [show, setShow] = useState(true);
  const transitions = useTransition(show ? [0] : [], {
    keys: (item) => item,
    ...PANEL_TRANSITION,
    onRest: () => {
      if (!show) {
        navigation.popOverlay();
      }
    },
  });

  const hoverButtonSound = useSoundEffect(ui.hoverSound);
  const backButtonSound = useSoundEffect(ui.backSound);

  const handlePreviewClick = () => {
    textWindowRef.current?.executeCommand({
      subCommand: 'setText',
      text: previewText,
    });
  };

  const handleExit = () => {
    backButtonSound();
    setShow(false);
  };

  const setSliderValue = (key: (typeof SLIDER_KEYS)[number], value: number) => {
    settingsState[key] = value;
    if (key === 'text_speed' && textWindowRef.current) {
      // Restart once the latest speed has been applied to the text node.
      clearTimeout(textWindowReplayRef.current);
      textWindowReplayRef.current = setTimeout(handlePreviewClick, 100);
    }
  };

  return transitions((style) => (
    <animated.backdrop
      filters={[{ type: 'blur', radius: ui.backdrop.blurRadius }]}
      opacity={style.opacity}
      interactive={show}
    >
      <sprite label="设置遮罩" src={ui.backdrop.mask} onClick={handleExit} />
      <animated.sprite
        label="设置面板"
        src={ui.panel.src}
        pivot={ui.panel.pivot}
        x={ui.panel.position.x}
        y={style.offsetY.to((value) => ui.panel.position.y + value)}
        opacity={style.opacity}
        scale={style.scale}
      >
        <text label="标题" text={ui.title.text} {...ui.title.position} {...ui.title.textStyle} />
        <Button sprite={{ src: ui.closeButton.fileNames }} {...ui.closeButton.position} onPress={handleExit} />

        {Object.entries(ui.items).map(
          ([key, { visible, label }]) =>
            visible && <text key={key} text={label.text} {...label.position} {...label.textStyle} />,
        )}
        {SLIDER_KEYS.map(
          (key) =>
            ui.items[key].visible && (
              <Slider
                key={key}
                label={key}
                {...ui.items[key].controlPosition}
                appearance={ui.items[key].appearance}
                value={settings[key]}
                onValueChange={(value) => setSliderValue(key, value)}
                onMouseEnter={hoverButtonSound}
              />
            ),
        )}
        {CHECKBOX_KEYS.map(
          (key) =>
            ui.items[key].visible && (
              <Checkbox
                key={key}
                label={key}
                {...ui.items[key].controlPosition}
                appearance={ui.items[key].appearance}
                checked={settings[key]}
                onCheckedChange={(checked) => {
                  settingsState[key] = checked;
                }}
                onMouseEnter={hoverButtonSound}
              />
            ),
        )}
        {ui.preview.visible && (
          <sprite
            label="文字速度预览"
            src={ui.preview.src}
            {...ui.preview.position}
            cursor="pointer"
            onClick={handlePreviewClick}
          >
            <text
              label="对话内容"
              ref={textWindowRef}
              text={previewText}
              {...ui.preview.content.position}
              {...ui.preview.content.textStyle}
              pivot={[0.5, 0.5]}
              printMode="typewriter"
              printSpeed={Math.max(1, ui.preview.printSpeed * settings.text_speed)}
              interactive={false}
            />
          </sprite>
        )}
        {ui.items.display.visible && (
          <Select
            label="display"
            {...ui.items.display.controlPosition}
            appearance={ui.items.display.appearance}
            zIndex={1}
            value={String(selectedDisplayIndex)}
            options={ui.displayOptions.map(({ text }, index) => ({ text, value: String(index) }))}
            onValueChange={(index) => {
              settingsState.display = { ...ui.displayOptions[Number(index)].display };
            }}
            onMouseEnter={hoverButtonSound}
          />
        )}
      </animated.sprite>
    </animated.backdrop>
  ));
}
