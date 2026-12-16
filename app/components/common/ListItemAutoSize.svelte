<script module lang="ts">
    import { Canvas, CanvasView, Paint } from '@nativescript-community/ui-canvas';
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    import { Color } from '@nativescript/core';
    import type { Snippet } from 'svelte';
    import { colors, designStyle, fontScale } from '~/variables';
    import type { IListItem } from './OptionSelect.svelte';
    import type { GroupPosition } from '~/utils/settings/settingsGroups';
    import { groupRowClass } from '~/utils/settings/groupClass';
    const linePaint = new Paint();
    linePaint.strokeWidth = 1;
</script>

<script lang="ts">
    interface Props {
        showBottomLine?: boolean;
        item: IListItem;
        fontSize?: number;
        fontWeight?: any;
        subtitleFontSize?: number;
        columns?: string;
        mainCol?: number;
        onLinkTap?: (event) => void;
        onLongPress?: (event) => void;
        onDraw?: (item: IListItem, event: { canvas: Canvas; object: CanvasView }) => void;
        // modern settings: the row is part of a rounded card (css classes), with smaller texts
        groupPosition?: GroupPosition;
        children?: Snippet;
        [key: string]: any;
    }
    const {
        children,
        columns = '*,auto',
        fontSize = 21,
        fontWeight = 'normal',
        groupPosition = null,
        item,
        mainCol = 0,
        onDraw = null,
        onLinkTap = null,
        onLongPress = null,
        showBottomLine = false,
        subtitleFontSize = 15,
        ...rest
    }: Props = $props();

    // technique for only specific properties to get updated on store change
    const { colorOnSurface, colorOnSurfaceVariant, colorOutlineVariant, colorPrimary } = $derived($colors);

    // modern: lighter full width separators
    const modern = $derived($designStyle === 'modern');
    $effect.pre(() => {
        linePaint.color = modern ? new Color(colorOnSurface).setAlpha(30).hex : colorOutlineVariant;
    });
    const rightValue = $derived(typeof item.rightValue === 'function' ? item.rightValue() : item.rightValue);
    const titleFontSize = $derived(groupPosition ? 16 : fontSize);
    const secondaryFontSize = $derived(groupPosition ? 13 : subtitleFontSize);

    function draw(event: { canvas: Canvas; object: CanvasView }) {
        const canvas = event.canvas;
        const canvasHeight = canvas.getHeight();
        const canvasWidth = canvas.getWidth();

        // grouped rows are drawn as a card from css (groupRowClass)
        if (!groupPosition && (item.showBottomLine || showBottomLine)) {
            event.canvas.drawLine(modern ? 0 : 20, canvasHeight - 1, canvasWidth, canvasHeight - 1, linePaint);
        }
        (item.onDraw || onDraw)?.(item, event);
    }

    // grouped rows (modern cards) are denser
    const addedPadding = $derived(groupPosition ? (item.subtitle?.length > 0 ? 10 : 14) : (item.subtitle?.length > 0 ? 6 : 10) + (__ANDROID__ ? 8 : 12));
</script>

<canvasview
    class={groupRowClass(groupPosition)}
    {columns}
    padding="0 16 0 16"
    rippleColor={item.color || colorPrimary}
    ondraw={draw}
    use:conditionalEvent={{ condition: !!(item.onLongPress || onLongPress), event: 'longPress', callback: item.onLongPress || onLongPress }}
    {...rest}>
    <!-- <label
        fontFamily={leftIconFonFamily}
        fontSize={iconFontSize}
        marginLeft="-10"
        text={leftIcon}
        verticalAlignment="middle"
        visibility={!!leftIcon ? 'visible' : 'collapse'}
        width={iconFontSize * 2} /> -->
    <label
        col={mainCol}
        color={item.titleColor || item.color || colorOnSurface}
        disableCss={true}
        {fontWeight}
        html={item.html}
        paddingBottom={addedPadding}
        paddingTop={addedPadding}
        text={item.text}
        textWrap={true}
        verticalTextAlignment="center"
        {...item.titleProps || rest.titleProps}
        use:conditionalEvent={{ condition: !!(item.onLinkTap || onLinkTap), event: 'linkTap', callback: item.onLinkTap || onLinkTap }}>
        <cspan fontSize={titleFontSize * $fontScale} lineHeight={titleFontSize * $fontScale * 1.3} text={item.title || item.name} />
        <cspan color={item.subtitleColor || colorOnSurfaceVariant} fontSize={(item.subtitleFontSize || secondaryFontSize) * $fontScale} text={item.subtitle ? '\n' + item.subtitle : null} />
    </label>

    <!-- value after the main column: a chip in modern cards, like popover menus -->
    {#if groupPosition}
        <label
            class="modernChip"
            col={mainCol + 1}
            marginLeft={16}
            text={rightValue}
            verticalAlignment="middle"
            visibility={rightValue ? 'visible' : 'collapse'} />
    {:else}
        <label
            col={mainCol + 1}
            color={item.subtitleColor || ($designStyle === 'modern' ? colorOnSurfaceVariant : undefined)}
            disableCss={true}
            fontSize={(item.rightValueFontSize || secondaryFontSize) * $fontScale}
            marginLeft={16}
            text={rightValue}
            textAlignment="right"
            verticalAlignment="middle"
            visibility={rightValue ? 'visible' : 'collapse'} />
    {/if}
    {@render children?.()}
</canvasview>
