<script module lang="ts">
    import { Canvas, CanvasView, LayoutAlignment, Paint, StaticLayout } from '@nativescript-community/ui-canvas';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    // import { showToolTip } from '~/utils/utils';
    import { actionBarButtonHeight, colors, fonts } from '~/variables';
    const iconPaint = new Paint();
</script>

<script lang="ts">
    interface Props {
        isVisible?: boolean;
        isHidden?: boolean;
        white?: boolean;
        isEnabled?: boolean;
        small?: boolean;
        gray?: boolean;
        isSelected?: boolean;
        text?: string;
        fontFamily?: string;
        selectedColor?: string;
        color?: string;
        onLongPress?: (event) => void;
        fontSize?: number;
        size?: number;
        tooltip?: string;
        rounded?: boolean;
        shape?: string;
        height?: number | string;
        width?: number | string;
        [key: string]: any;
    }
    const {
        color = null,
        fontFamily = null,
        fontSize = 0,
        gray = false,
        height = null,
        isEnabled = true,
        isHidden = false,
        isSelected = false,
        isVisible = true,
        onLongPress = null,
        rounded = true,
        selectedColor = null,
        shape = null,
        size = null,
        small = false,
        text = null,
        tooltip = null,
        white = false,
        width = null,
        ...rest
    }: Props = $props();

    const { colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $derived($colors);
    $effect.pre(() => {
        iconPaint.fontFamily = $fonts.mdi;
    });

    let canvas: NativeViewElementNode<CanvasView>;

    const actualSize = $derived(size ?? (small ? 30 : $actionBarButtonHeight));
    const actualSelectedColor = $derived(selectedColor ?? (white ? 'white' : undefined));
    const actualColor = $derived(color || (!isEnabled || gray ? colorOnSurfaceVariant : colorOnSurface));
    const actualLongPress = $derived(
        onLongPress || tooltip
            ? (event) => {
                  if (event.ios && event.ios.state !== 3) {
                      return;
                  }
                  if (onLongPress) {
                      onLongPress(event);
                  } else {
                      //   showToolTip(tooltip);
                  }
              }
            : null
    );
    $effect(() => {
        void text;
        canvas?.nativeView?.redraw();
    });

    function onCanvasDraw({ canvas, object }: { canvas: Canvas; object: CanvasView }) {
        iconPaint.fontFamily = fontFamily || $fonts.mdi;
        iconPaint.textSize = fontSize ? fontSize : small ? 16 : 24;
        iconPaint.color = isEnabled ? (isSelected ? actualSelectedColor || colorPrimary : actualColor) : 'lightgray';
        const canvasWidth = canvas.getWidth();
        const h2 = canvas.getHeight() / 2;
        const staticLayout = new StaticLayout(text, iconPaint, canvasWidth, LayoutAlignment.ALIGN_CENTER, 1, 0, true);
        canvas.translate(0, h2 - staticLayout.getHeight() / 2);
        staticLayout.draw(canvas);
    }
</script>

<canvasview
    bind:this={canvas}
    borderRadius={shape === 'round' || (rounded && !shape) ? actualSize / 2 : null}
    disableCss={true}
    rippleColor={actualColor}
    visibility={isVisible ? 'visible' : isHidden ? 'hidden' : 'collapse'}
    ondraw={onCanvasDraw}
    {...rest}
    height={height || actualSize}
    width={width || actualSize}
    use:conditionalEvent={{ condition: !!actualLongPress, event: 'longPress', callback: actualLongPress }} />
