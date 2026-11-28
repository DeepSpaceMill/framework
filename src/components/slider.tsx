import { Slider as KitSlider, type SliderProps as KitSliderProps } from '@momoyu-ink/kit';
import type { SliderAppearanceUiData } from '../data/ui';

interface SliderProps extends Omit<KitSliderProps, 'thumb' | 'track'> {
  appearance: SliderAppearanceUiData;
}

export function Slider({ appearance, ...props }: SliderProps) {
  const { fileNames: trackImages, ...track } = appearance.track;
  const { fileNames: thumbImages, ...thumb } = appearance.thumb;
  return (
    <KitSlider
      {...props}
      track={{ ...track, mode: 'nineslice', src: trackImages }}
      thumb={{ ...thumb, mode: 'nineslice', src: thumbImages }}
    />
  );
}
