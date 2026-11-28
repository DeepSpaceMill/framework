import { Checkbox as KitCheckbox, type CheckboxProps as KitCheckboxProps } from '@momoyu-ink/kit';
import type { CheckboxAppearanceUiData } from '../data/ui';

interface CheckboxProps extends Omit<KitCheckboxProps, 'checkedSprite' | 'uncheckedSprite'> {
  appearance: CheckboxAppearanceUiData;
}

export function Checkbox({ appearance, ...props }: CheckboxProps) {
  const { checked, unchecked, ...size } = appearance;
  const { fileNames: checkedImages, ...checkedSprite } = checked;
  const { fileNames: uncheckedImages, ...uncheckedSprite } = unchecked;
  return (
    <KitCheckbox
      {...props}
      uncheckedSprite={{ ...size, ...uncheckedSprite, mode: 'nineslice', src: uncheckedImages }}
      checkedSprite={{ ...size, ...checkedSprite, mode: 'nineslice', src: checkedImages }}
    />
  );
}
