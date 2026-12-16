<script lang="ts">
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import { Color } from '@nativescript/core';
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import HourlyItem from '~/components/HourlyItem.svelte';
    import { formatDate } from '~/helpers/locale';
    import { isEInkStore, onThemeChanged } from '~/helpers/theme';
    import { modernColors } from '~/helpers/modernTheme';
    import { iconService } from '~/services/icon';
    import { accentFontWeight, colors, designStyle, fontScale, onUnitsChanged } from '~/variables';

    const { items, ...rest }: { items: any[]; [key: string]: any } = $props();
    const { colorBackground, colorOnSurface, colorOutline } = $derived($colors);
    // modern: the hourly views sit in cards, the edges fade into the card color
    const edgeColor = $derived($designStyle === 'modern' ? $modernColors.colorModernCard : colorBackground);

    let collectionView = $state.raw<NativeViewElementNode<CollectionView>>();
    let showLeftShadowOpacity = $state(0);
    let showRightShadowOpacity = $state(1);
    // modern: a chip on the left names the day of the first visible hour, once scrolled
    let firstVisibleIndex = $state(0);
    const columnWidth = $derived(68 * $fontScale);
    const dayChipText = $derived(
        $designStyle === 'modern' && firstVisibleIndex > 0 && items?.[firstVisibleIndex] ? formatDate(items[firstVisibleIndex].time, 'ddd', items[firstVisibleIndex].timezoneOffset) : ''
    );

    function onDataPopulated() {
        showLeftShadowOpacity = 0;
        showRightShadowOpacity = 1;
        firstVisibleIndex = 0;
        collectionView?.nativeView?.scrollToIndex(0, false);
    }

    function onScrollEvent(event) {
        firstVisibleIndex = Math.floor(event.scrollOffset / columnWidth);
        showLeftShadowOpacity = Math.min(event.scrollOffset, 60) / 60;
        showRightShadowOpacity = Math.min(event.scrollSize - event.scrollOffset, 60) / 60;
    }

    function refreshVisibleItems() {
        collectionView?.nativeView?.refreshVisibleItems();
    }

    onUnitsChanged(refreshVisibleItems);
    onThemeChanged(refreshVisibleItems);

    function selectTemplate(item, index, items): 'animated' | 'default' {
        if (iconService.animated) {
            return 'animated';
        }
        return 'default';
    }
</script>

<gridlayout borderBottomColor={colorOutline} borderBottomWidth={$isEInkStore ? 1 : 0} {...rest}>
    <CollectionViewList
        bind:element={collectionView}
        id="hourly"
        colWidth={68 * $fontScale}
        height="100%"
        isBounceEnabled={false}
        itemIdGenerator={(_item, index) => index}
        itemTemplateSelector={selectTemplate}
        {items}
        nestedScrollingEnabled={false}
        orientation="horizontal"
        rowHeight="100%"
        ondataPopulated={onDataPopulated}
        onscroll={onScrollEvent}>
        {#snippet template_animated({ item })}
            <HourlyItem animated={true} {item} />
        {/snippet}
        {#snippet children({ item })}
            <HourlyItem {item} />
        {/snippet}
    </CollectionViewList>
    <absolutelayout
        background={`linear-gradient(to right, ${edgeColor}, ${new Color(edgeColor).setAlpha(0)})`}
        height="100%"
        horizontalAlignment="left"
        isUserInteractionEnabled={false}
        opacity={showLeftShadowOpacity}
        width={40} />
    <absolutelayout
        background={`linear-gradient(to right, ${new Color(edgeColor).setAlpha(0)}, ${edgeColor})`}
        height="100%"
        horizontalAlignment="right"
        isUserInteractionEnabled={false}
        opacity={showRightShadowOpacity}
        width={40} />
    {#if dayChipText}
        <label
            backgroundColor={new Color(colorOnSurface).setAlpha(220).hex}
            borderRadius={10 * $fontScale}
            color={colorBackground}
            fontSize={11 * $fontScale}
            fontWeight={$accentFontWeight}
            horizontalAlignment="left"
            isUserInteractionEnabled={false}
            marginLeft={4}
            marginTop={3 * $fontScale}
            padding={`${2 * $fontScale} ${8 * $fontScale}`}
            text={dayChipText}
            verticalAlignment="top" />
    {/if}
</gridlayout>
