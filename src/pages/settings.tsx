import {
  useNavigation,
  animated,
  Button,
  type Node,
  useSoundEffect,
  useTransition,
} from '@momoyu-ink/kit';
import { useRef, useState } from 'react';
import { Checkbox } from '../components/checkbox';
import { Select } from '../components/select';
import { Slider } from '../components/slider';
import { useSnapshot } from 'valtio';
import { SettingsData, settingsState } from '../state/settings';

const PREVIEW_TEXT = '点击这里预览文本框的效果设置';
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
  const textWindowRef = useRef<Node>(null);
  const textWindowReplayRef = useRef<number>(0);
  const pendingCloseActionRef = useRef<(() => void) | null>(null);
  const [show, setShow] = useState(true);
  const transitions = useTransition(show ? [0] : [], {
    keys: (item) => item,
    ...PANEL_TRANSITION,
    onRest: () => {
      if (!show) {
        pendingCloseActionRef.current?.();
        pendingCloseActionRef.current = null;
      }
    },
  });

  const hoverButtonSound = useSoundEffect('audio/cursor_style_4.opus');
  const backButtonSound = useSoundEffect('audio/back_style_5_001.opus');

  const settings = useSnapshot(settingsState);

  const handlePreviewClick = () => {
    textWindowRef.current?.executeCommand({
      subCommand: 'setText',
      text: PREVIEW_TEXT,
    });
  };

  const requestClose = (afterClose?: () => void) => {
    pendingCloseActionRef.current = afterClose ?? (() => navigation.popOverlay());
    setShow(false);
  };

  const handleExit = () => {
    backButtonSound();
    requestClose();
  };

  const setValue = (key: keyof SettingsData, value: any) => {
    (settingsState[key] as any) = value;

    if (key === 'text_speed' && textWindowRef.current) {
      // Restart the preview text to apply the new text speed immediately
      if (textWindowReplayRef.current) {
        clearTimeout(textWindowReplayRef.current);
      }

      textWindowReplayRef.current = setTimeout(() => {
        textWindowRef.current?.executeCommand({
          subCommand: 'setText',
          text: PREVIEW_TEXT,
        });
      }, 100);
    }
  };

  return transitions((style, _) => (
    <animated.backdrop filters={[{ type: 'blur', radius: 4 }]} opacity={style.opacity} interactive={show}>
      <animated.sprite label="透明遮罩" src="ui/mask-transparent.png" onClick={handleExit} />
      <animated.sprite
        label="背景图"
        src="ui/sl_bg.png"
        pivot={[0.5, 0.5]}
        x={960}
        y={style.offsetY.to((value) => 540 + value)}
        opacity={style.opacity}
        scale={style.scale}
      >
        <text label="标题" text="SETTINGS" fontSize={48} fillColor="white" x={64} y={54} />
        <Button
          sprite={{ src: ['ui/sl_close.png', 'ui/sl_close_hover.png', 'ui/sl_close_press.png'] }}
          x={1532}
          y={62}
          onPress={handleExit}
        />

        <hbox x={180} y={300} gap={139}>
          <vbox gap={36}>
            <hbox width={581} height={54} justifyContent="space-between" zIndex={1}>
              <text text="窗口尺寸" fontSize={36} fillColor="#ffffff" />
              <Select
                fontSize={32}
                color="#ffffff"
                mode="nineslice"
                bounds={[0.25, 0.25, 0.25, 0.25]}
                targetWidth={401}
                targetHeight={54}
                value={settings.display}
                options={[
                  { text: '全屏（无边框窗口）', value: 'fullscreen' },
                  { text: '1920 x 1080', value: '1080' },
                  { text: '1280 x 720', value: '720' },
                ]}
                onValueChange={(value) => setValue('display', value)}
                onMouseEnter={hoverButtonSound}
              />
            </hbox>
            <hbox width={581} height={54} justifyContent="space-between">
              <text text="背景音量" fontSize={36} fillColor="#ffffff" />
              <Slider
                y={7}
                targetWidth={401}
                targetHeight={40}
                value={settings.volume_bgm}
                onValueChange={(v) => setValue('volume_bgm', v)}
                onMouseEnter={hoverButtonSound}
              />
            </hbox>
            <hbox width={581} height={54} justifyContent="space-between">
              <text text="音效音量" fontSize={36} fillColor="#ffffff" />
              <Slider
                y={7}
                targetWidth={401}
                targetHeight={40}
                value={settings.volume_se}
                onValueChange={(v) => setValue('volume_se', v)}
                onMouseEnter={hoverButtonSound}
              />
            </hbox>
            <hbox width={581} height={54} justifyContent="space-between">
              <text text="语音音量" fontSize={36} fillColor="#ffffff" />
              <Slider
                y={7}
                targetWidth={401}
                targetHeight={40}
                value={settings.volume_voice}
                onValueChange={(v) => setValue('volume_voice', v)}
                onMouseEnter={hoverButtonSound}
              />
            </hbox>
          </vbox>

          <vbox gap={36}>
            <hbox width={581} height={54} justifyContent="space-between">
              <text text="文字速度" fontSize={36} fillColor="#ffffff" />
              <Slider
                y={7}
                targetWidth={401}
                targetHeight={40}
                value={settings.text_speed}
                onValueChange={(v) => setValue('text_speed', v)}
                onMouseEnter={hoverButtonSound}
              />
            </hbox>
            <hbox width={581} height={54} justifyContent="space-between">
              <text text="自动间隔" fontSize={36} fillColor="#ffffff" />
              <Slider
                y={7}
                targetWidth={401}
                targetHeight={40}
                value={settings.auto_interval}
                onValueChange={(v) => setValue('auto_interval', v)}
                onMouseEnter={hoverButtonSound}
              />
            </hbox>
            <hbox width={581} height={54} justifyContent="space-between">
              <text text="跳过语音" fontSize={36} fillColor="#ffffff" />
              <Checkbox
                y={3}
                mode="nineslice"
                bounds={[0.01, 0.01, 0.98, 0.01]}
                targetWidth={401}
                targetHeight={48}
                checked={settings.skip_voice}
                onCheckedChange={(checked) => setValue('skip_voice', checked)}
                onMouseEnter={hoverButtonSound}
              />
            </hbox>
            <hbox width={581} height={54} justifyContent="space-between">
              <text text="仅跳过已读" fontSize={36} fillColor="#ffffff" />
              <Checkbox
                y={3}
                mode="nineslice"
                bounds={[0.01, 0.01, 0.98, 0.01]}
                targetWidth={401}
                targetHeight={48}
                checked={settings.skip_read_only}
                onCheckedChange={(checked) => setValue('skip_read_only', checked)}
                onMouseEnter={hoverButtonSound}
              />
            </hbox>
          </vbox>
        </hbox>

        <container label="文本框容器" x={262} y={680} onClick={handlePreviewClick}>
          <sprite label="文本框" src="ui/settings_preview.png" cursor="pointer">
            <text
              label="对话内容"
              ref={textWindowRef}
              text={PREVIEW_TEXT}
              fontSize={36}
              fillColor="#ffffff"
              anchor={[0.5, 0.5]}
              pivot={[0.5, 0.5]}
              printMode="typewriter"
              printSpeed={Math.max(1, 20 * settings.text_speed)}
              interactive={false}
            />
          </sprite>
        </container>
      </animated.sprite>
    </animated.backdrop>
  ));
}
