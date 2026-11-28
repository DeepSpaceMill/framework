import { Select as KitSelect, type SelectProps as KitSelectProps } from '@momoyu-ink/kit';
import type { SelectAppearanceUiData } from '../data/ui';

interface SelectProps
  extends Omit<
    KitSelectProps,
    'list' | 'option' | 'textStyle' | 'trigger' | 'textOffsetX' | 'textOffsetY' | 'textAlign'
  > {
  appearance: SelectAppearanceUiData;
}

export function Select({ appearance, ...props }: SelectProps) {
  const { fileNames: triggerImages, ...trigger } = appearance.trigger;
  const { fileNames: optionImages, ...option } = appearance.option;
  const { offset, ...list } = appearance.list;
  return (
    <KitSelect
      {...props}
      trigger={{ ...trigger, mode: 'nineslice', src: triggerImages }}
      list={{ ...list, mode: 'nineslice', offsetX: offset.x, offsetY: offset.y }}
      option={{ ...option, mode: 'nineslice', src: optionImages }}
      textStyle={appearance.textStyle}
      textOffsetX={appearance.textOffset.x}
      textOffsetY={appearance.textOffset.y}
      textAlign={appearance.textAlign}
    />
  );
}
