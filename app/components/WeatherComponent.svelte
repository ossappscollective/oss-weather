<script lang="ts">
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import { Application } from '@nativescript/core';
    import DailyView from '~/components/DailyView.svelte';
    import TopWeatherView from '~/components/TopWeatherView.svelte';
    import { computeWindyViewMinHeight } from '~/components/WindyView.svelte';
    import { onThemeChanged } from '~/helpers/theme';
    import { WeatherLocation } from '~/services/api';
    import { iconService, onIconAnimationsChanged } from '~/services/icon';
    import { notifyChartScrolled } from '~/utils/charts/chartEvents';
    import { actionBarHeight, fontScale, hourlyViewData, hourlyViewMode, isMacCatalyst, onFontScaleChanged, onUnitsChanged, topViewHeight, windowInset, windowSize } from '~/variables';

    const MIN_TOP_VIEW_HEIGHT = 370;

    interface TopViewHeightParams {
        windowWidth: number;
        windowHeight: number;
        actionBarHeight: number;
        insetTop: number;
        insetBottom: number;
        fontScale: number;
        resizableWindow: boolean;
    }

    function computeTopViewHeight({ actionBarHeight, fontScale, insetBottom, insetTop, resizableWindow, windowHeight, windowWidth }: TopViewHeightParams) {
        // on phones use the longest side so rotating does not change the height
        const availableHeight = resizableWindow ? windowHeight : Math.max(windowWidth, windowHeight);
        return Math.max((availableHeight - actionBarHeight - insetBottom - insetTop - 100) * 0.6 * Math.sqrt(fontScale), MIN_TOP_VIEW_HEIGHT);
    }

    interface Props {
        items: any[];
        weatherLocation: WeatherLocation;
        fakeNow?: any;
        fullRefresh?: boolean;
        ontap?: (item) => void;
        onradar?: () => void;
        [key: string]: any;
    }
    const { items, weatherLocation, fakeNow = null, fullRefresh = false, ontap, onradar, ...rest }: Props = $props();

    const { bottom: windowInsetBottom, top: windowInsetTop } = $derived($windowInset);
    let collectionView: NativeViewElementNode<CollectionView> = $state();
    const topHeight = $derived.by(() => {
        const height = computeTopViewHeight({
            windowWidth: $windowSize.width,
            windowHeight: $windowSize.height,
            actionBarHeight: $actionBarHeight,
            insetTop: windowInsetTop,
            insetBottom: windowInsetBottom,
            fontScale: $fontScale,
            resizableWindow: isMacCatalyst
        });
        return $hourlyViewMode === 'windy' ? Math.max(height, $topViewHeight + computeWindyViewMinHeight($hourlyViewData, $fontScale)) : height;
    });
    $effect(() => {
        // read to re-run when it changes
        void topHeight;
        collectionView?.nativeView?.refresh();
    });

    let isLayedout = false;
    function onCollectionViewLayoutCompleted() {
        if (!isLayedout) {
            isLayedout = true;
            try {
                (Application.android.foregroundActivity as android.app.Activity).reportFullyDrawn();
            } catch (err) {}
        }
    }
    function refreshVisibleItems() {
        if (fullRefresh) {
            collectionView?.nativeView?.refresh();
        } else {
            collectionView?.nativeView?.refreshVisibleItems();
        }
    }

    onThemeChanged(refreshVisibleItems);
    onUnitsChanged(refreshVisibleItems);
    onIconAnimationsChanged(refreshVisibleItems);
    onFontScaleChanged(refreshVisibleItems);

    function selectTemplate(item, index, items) {
        if (iconService.animated) {
            // if (iconService.usingLottie) {
            //     return index === 0 ? 'topView_lottie_animated' : 'lottie_animated';
            // }
            return index === 0 ? 'topView_animated' : 'animated';
        }
        return index === 0 ? 'topView' : 'default';
    }
</script>

<CollectionViewList
    bind:element={collectionView}
    id="main"
    {...rest}
    itemIdGenerator={(_item, index) => index}
    itemTemplateSelector={selectTemplate}
    {items}
    ios:animateItemUpdate={false}
    ios:autoReloadItemOnLayout={true}
    paddingBottom={(__ANDROID__ ? $windowInset.bottom : 0) + 16}
    onlayoutCompleted={onCollectionViewLayoutCompleted}
    onscroll={notifyChartScrolled}>
    {#snippet template_topView({ item })}
        <TopWeatherView {fakeNow} height={topHeight} {item} {weatherLocation} {onradar} ontap={() => ontap?.(item)} />
    {/snippet}
    {#snippet template_topView_animated({ item })}
        <TopWeatherView animated={true} {fakeNow} height={topHeight} {item} {weatherLocation} {onradar} ontap={() => ontap?.(item)} />
    {/snippet}
    {#snippet template_animated({ item })}
        <DailyView animated={true} {item} ontap={() => ontap?.(item)} />
    {/snippet}
    {#snippet children({ item })}
        <DailyView {item} ontap={() => ontap?.(item)} />
    {/snippet}
</CollectionViewList>
