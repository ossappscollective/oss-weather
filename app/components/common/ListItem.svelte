<script module lang="ts">
    import { Canvas, CanvasView } from '@nativescript-community/ui-canvas';
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    import { Color } from '@nativescript/core';
    import type { Snippet } from 'svelte';
    import { colors, designStyle, fontScale, fonts } from '~/variables';
    import type { IListItem } from './OptionSelect.svelte';
    import { textFontFamily } from '~/utils/design/designStyle';
</script>

<script lang="ts">
    interface Props {
        showBottomLine?: boolean;
        extraPaddingLeft?: number;
        iconFontSize?: number;
        fontSize?: number;
        fontWeight?: string | number;
        subtitleFontSize?: number;
        columns?: string;
        mainCol?: number;
        onLongPress?: (item, event) => void;
        leftIconFonFamily?: string;
        color?: string | Color;
        subtitleColor?: string | Color;
        item: IListItem;
        onDraw?: (event: { canvas: Canvas; object: CanvasView }) => void;
        children?: Snippet;
        [key: string]: any;
    }
    const {
        children,
        color = null,
        columns = '*',
        extraPaddingLeft = 0,
        fontSize = 17,
        fontWeight = 500,
        iconFontSize = 24,
        item,
        leftIconFonFamily = null,
        mainCol = 0,
        onDraw = null,
        onLongPress = null,
        showBottomLine = false,
        subtitleColor = null,
        subtitleFontSize = 14,
        ...rest
    }: Props = $props();

    // technique for only specific properties to get updated on store change
    const { colorOnSurface, colorOnSurfaceVariant, colorOutlineVariant, colorPrimary } = $derived($colors);
    // modern: popovers do not inherit the root font, set it; a group starts with a light full width line
    const modern = $derived($designStyle === 'modern');
    const fontFamily = $derived(textFontFamily($designStyle));
    const groupLineColor = $derived(new Color(colorOnSurface).setAlpha(30).hex);
</script>

<canvasview
    {columns}
    padding="0 16 0 16"
    rippleColor={colorPrimary}
    use:conditionalEvent={{ condition: !!(item.onLongPress || onLongPress), event: 'longPress', callback: item.onLongPress || onLongPress }}
    {...rest}>
    <canvaslabel col={mainCol} color={item.color || color || colorOnSurface} {fontFamily} ondraw={onDraw}>
        <cgroup paddingBottom={item.subtitle ? 10 : 0} verticalAlignment="middle">
            <cspan
                color={item.iconColor}
                fontFamily={leftIconFonFamily || $fonts.mdi}
                fontSize={iconFontSize * $fontScale}
                paddingLeft="8"
                text={item.icon}
                visibility={item.icon ? 'visible' : 'hidden'}
                width={iconFontSize * 2} />
        </cgroup>
        <cgroup paddingLeft={(item.icon ? 38 * $fontScale : 0) + extraPaddingLeft} textAlignment="left" verticalAlignment="middle">
            <cspan fontSize={(item.fontSize || fontSize) * $fontScale} {fontWeight} text={item.title || item.name} />
            <cspan
                color={item.subtitleColor || subtitleColor || colorOnSurfaceVariant}
                fontSize={(item.subtitleFontSize || subtitleFontSize) * $fontScale}
                text={item.subtitle ? '\n' + item.subtitle : ''}
                visibility={item.subtitle ? 'visible' : 'hidden'} />
        </cgroup>
        {#if item.rightValue}
            <cspan
                color={colorOnSurfaceVariant}
                fontSize={13 * $fontScale}
                text={typeof item.rightValue === 'function' ? item.rightValue() : item.rightValue}
                textAlignment="right"
                verticalAlignment="middle" />
        {/if}
    </canvaslabel>
    {@render children?.()}
    {#if modern && item.groupStart}
        <line color={groupLineColor} height="1" startX="0" startY="0" stopX="100%" stopY="0" strokeWidth="1" verticalAlignment="top" />
    {/if}
    {#if showBottomLine}
        <line color={colorOutlineVariant} height="1" startX="20" startY="0" stopX="100%" stopY="0" strokeWidth="1" verticalAlignment="bottom" />
    {/if}
</canvasview>
