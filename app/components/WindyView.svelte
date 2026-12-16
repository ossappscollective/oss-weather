<script lang="ts">
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { Align, Canvas, Paint } from '@nativescript-community/ui-canvas';
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    import { get } from 'svelte/store';
    import WindyItem from '~/components/WindyItem.svelte';
    import { isEInkStore, onThemeChanged } from '~/helpers/theme';
    import { iconService } from '~/services/icon';
    import type { Hourly } from '~/services/providers/weather';
    import { WeatherProps, appPaint, getWeatherDataIcon, mdiPaint, wdPaint, wiPaint } from '~/services/weatherData';
    import { colors, designStyle, fontScale, onUnitsChanged } from '~/variables';
    import { modernDataColor, styledDataIcon } from '~/utils/design/designStyle';
    import { ICON_ROW_SCALE, type WindyItemData, getRowUnits } from './WindyChart';

    const HEADER_WIDTH = 40;
    const headerTextPaint = new Paint();
    headerTextPaint.setTextAlign(Align.LEFT);

    const { items, dataToShow, ...rest }: { items: Hourly[]; dataToShow: WeatherProps[]; [key: string]: any } = $props();
    const sortOrder = [WeatherProps.iconId, WeatherProps.temperature, WeatherProps.precipAccumulation];

    const actionDataToShow = $derived(
        [...dataToShow].sort((first, second) => {
            // Get indices of first and second in sortOrder
            let indexFirst = sortOrder.indexOf(first);
            let indexSecond = sortOrder.indexOf(second);
            if (indexFirst === -1) indexFirst = 1000;
            if (indexSecond === -1) indexSecond = 1000;
            // Compare indices to determine order
            return indexFirst - indexSecond;
        })
    );

    let collectionView = $state.raw<NativeViewElementNode<CollectionView>>();

    const { colorOnSurface, colorOnSurfaceVariant, colorOutline } = $derived($colors);

    // Prepare enriched items for WindyItem
    const windyItems = $derived(prepareItems(items, actionDataToShow));

    function prepareItems(hourlyItems: Hourly[], dataProps: WeatherProps[]): WindyItemData[] {
        if (!hourlyItems?.length) return [];

        const temps = hourlyItems.map((hour) => hour.temperature).filter((temperature) => temperature != null);
        const min = temps.length ? Math.min(...temps) : 0;
        const max = temps.length ? Math.max(...temps) : 0;
        const delta = max - min || 1;

        const precips = hourlyItems.map((hour) => hour.precipAccumulation).filter((precip) => precip != null);
        const minPrecips = precips.length ? Math.min(...precips) : 0;
        const maxPrecip = precips.length ? Math.max(...precips) : 0;
        const precipsDelta = maxPrecip - minPrecips || 1;

        return hourlyItems.map((hour, index) => {
            const curveTempPoints = [
                hourlyItems[index - 3]?.temperature,
                hourlyItems[index - 2]?.temperature,
                hourlyItems[index - 1]?.temperature,
                hour.temperature,
                hourlyItems[index + 1]?.temperature,
                hourlyItems[index + 2]?.temperature,
                hourlyItems[index + 3]?.temperature
            ]
                .filter((value) => value !== undefined)
                .map((value) => (value - min) / delta);
            const curvePrecipPoints = [
                hourlyItems[index - 3]?.precipAccumulation,
                hourlyItems[index - 2]?.precipAccumulation,
                hourlyItems[index - 1]?.precipAccumulation,
                hour.precipAccumulation,
                hourlyItems[index + 1]?.precipAccumulation,
                hourlyItems[index + 2]?.precipAccumulation,
                hourlyItems[index + 3]?.precipAccumulation
            ]
                .filter((value) => value !== undefined)
                .map((value) => (value - minPrecips) / precipsDelta);

            return {
                ...hour,
                index: index,
                min,
                max,
                tempDelta: hour.temperature != null ? (hour.temperature - min) / delta : 0,
                curveTempPoints,
                curvePrecipPoints,
                maxPrecip,
                prevWindSpeed: hourlyItems[index - 1]?.windSpeed,
                nextWindSpeed: hourlyItems[index + 1]?.windSpeed,
                prevWindGust: hourlyItems[index - 1]?.windGust,
                nextWindGust: hourlyItems[index + 1]?.windGust,
                prevAqi: hourlyItems[index - 1]?.aqi,
                nextAqi: hourlyItems[index + 1]?.aqi
            };
        });
    }

    function onDataPopulated() {
        collectionView?.nativeView?.scrollToIndex(0, false);
    }

    // function onScrollEvent(event) {
    //     showLeftShadowOpacity = Math.min(event.scrollOffset, 60) / 60;
    //     showRightShadowOpacity = Math.min(event.scrollSize - event.scrollOffset, 60) / 60;
    // }

    function refreshVisibleItems() {
        collectionView?.nativeView?.refreshVisibleItems();
    }

    onUnitsChanged(refreshVisibleItems);
    onThemeChanged(refreshVisibleItems);

    function selectTemplate(item, index, list) {
        if (iconService.animated) {
            return 'animated';
        }
        return 'default';
    }

    // Header canvas: draw row labels/icons for each row
    function drawHeader(event) {
        const canvas: Canvas = event.canvas;
        const canvasWidth = canvas.getWidth();
        const w2 = canvasWidth / 2;
        const dx = 3;
        // Update containerHeight from canvas (already in DIPs)
        const canvasHeight = canvas.getHeight();
        const rowHeight = canvasHeight / getRowUnits(actionDataToShow);

        const scale = $fontScale;
        headerTextPaint.setTextSize(11 * scale);

        // Hour row — draw a small label
        headerTextPaint.setColor(colorOnSurfaceVariant);

        let rowTop = rowHeight;
        for (const prop of actionDataToShow) {
            const rh = prop === WeatherProps.iconId ? rowHeight * ICON_ROW_SCALE : rowHeight;
            const rowMid = rowTop + rh * 0.5 + 3.5 * scale;
            // modern: data font icons in their palette color
            const { fontFamily, icon } = styledDataIcon(get(designStyle), getWeatherDataIcon(prop));
            if (icon && prop !== WeatherProps.iconId) {
                let paint: Paint;
                switch (fontFamily) {
                    case 'wd':
                        paint = wdPaint;
                        break;
                    case 'app':
                        paint = appPaint;
                        break;
                    case 'wi':
                        paint = wiPaint;
                        break;

                    default:
                        paint = mdiPaint;
                        break;
                }
                paint.setTextSize(12 * scale);
                paint.setColor((fontFamily === 'wd' && modernDataColor(prop)) || colorOnSurface);
                canvas.drawText(icon, canvasWidth / 2, rowMid, paint); // wi-thermometer
            } else {
                // headerTextPaint.setTextSize(9 * scale);
                // canvas.drawText(String(prop).substring(0, 4), dx, rowMid, headerTextPaint);
                // headerTextPaint.setTextSize(11 * scale);
            }

            rowTop += rh;
        }
    }
</script>

<gridlayout borderBottomColor={colorOutline} borderBottomWidth={$isEInkStore ? 1 : 0} columns={`${HEADER_WIDTH},*`} {...rest}>
    <canvasview col={0} ondraw={drawHeader} />

    <CollectionViewList
        bind:element={collectionView}
        col={1}
        colWidth={46 * $fontScale}
        isBounceEnabled={false}
        itemIdGenerator={(_item, index) => index}
        itemTemplateSelector={selectTemplate}
        items={windyItems}
        nestedScrollingEnabled={false}
        orientation="horizontal"
        rowHeight="100%"
        ondataPopulated={onDataPopulated}>
        {#snippet template_animated({ item })}
            <WindyItem animated={true} dataToShow={actionDataToShow} {item} />
        {/snippet}
        {#snippet children({ item })}
            <WindyItem dataToShow={actionDataToShow} {item} />
        {/snippet}
    </CollectionViewList>
    <!-- <absolutelayout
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
            width={40} /> -->
    <!-- </gridlayout> -->
</gridlayout>
