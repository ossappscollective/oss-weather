import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
import { Color } from '@nativescript/core';
import { screenHeightDips } from '~/variables';

export async function pickColor(color: Color | string, { alpha = true }: { alpha?: boolean } = {}) {
    const ColorPicker = (await import('@shared/components/ColorPicker.svelte')).default;
    return showBottomSheet<Color>({
        parent: null,
        view: ColorPicker,
        skipCollapsedState: true,
        props: {
            color,
            mode: 'grid',
            height: screenHeightDips * 0.8,
            alphaSupport: alpha
        }
    });
}
