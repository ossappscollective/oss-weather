<script lang="ts">
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { textAttributedString } from '~/utils/ui/attributedString';
    import { Align, Canvas, CanvasView, LayoutAlignment, Paint, StaticLayout } from '@nativescript-community/ui-canvas';
    import { CombinedChart } from '@nativescript-community/ui-chart';
    import { ApplicationSettings, Color, Page, StackLayout } from '@nativescript/core';
    import dayjs, { Dayjs } from 'dayjs';
    import AstronomyView from '~/components/astronomy/AstronomyView.svelte';
    import { computeWindyViewMinHeight } from '~/components/WindyChart';
    import WindyView from '~/components/WindyView.svelte';
    import { SETTINGS_DAILY_PAGE_HOURLY_MODE, SETTINGS_SHOW_CURRENT_DAY_DAILY, SHOW_CURRENT_DAY_DAILY } from '~/helpers/constants';
    import { formatDate, isSameDay, lc } from '~/helpers/locale';
    import { POLLENS_POLLUTANTS_TITLES, Pollutants, getPollutantIndex } from '~/services/airQualityData';
    import { mixColors } from '~/utils/design/modernThemeColors';
    import { WeatherLocation } from '~/services/api';
    import { iconService, onIconAnimationsChanged } from '~/services/icon';
    import type { DailyData, Hourly, Tide } from '~/services/providers/weather';
    import { WeatherProps, formatWeatherValue, getWeatherDataShortTitle, weatherDataService } from '~/services/weatherData';
    import { accentFontWeight, actionBarHeight, colors, designStyle, fontScale, hourlyViewData, hourlyViewMode, onFontScaleChanged, weatherDataLayout, windowInset } from '~/variables';
    import { textFontFamily } from '~/utils/design/designStyle';
    import DailyView from './DailyView.svelte';
    import CActionBar from './common/CActionBar.svelte';
    import ModernCardTitle from './common/ModernCardTitle.svelte';
    import { getDailySections } from '~/modules/registry';
    import HourlyChartView from './HourlyChartView.svelte';
    import HourlyView from './HourlyView.svelte';
    import TidesChartView from './TidesChartView.svelte';
    import WeatherIcon from './WeatherIcon.svelte';

    // lower bounds of the levels above the first one: european AQI bands (good, fair, moderate, poor,
    // very poor, extremely poor), pollen bands (none/low up to very high)
    const AQI_THRESHOLDS = [20, 40, 60, 80, 100];
    const POLLEN_THRESHOLDS = [1, 25, 50, 75, 100];

    // i18n keys and modern (muted) colors of the levels
    const AQI_LEVEL_KEYS = ['aqi_good', 'aqi_fair', 'aqi_moderate', 'aqi_poor', 'aqi_very_poor', 'aqi_extremely_poor'];
    const MODERN_LEVEL_COLORS = ['#639922', '#97C459', '#EF9F27', '#D85A30', '#E24B4A', '#7F77DD'];

    function levelIndex(value: number | null, thresholds: number[]) {
        if (value === null || !Number.isFinite(value)) {
            return null;
        }
        const index = thresholds.findIndex((threshold) => value < threshold);
        return index === -1 ? thresholds.length : index;
    }

    // filled part of a level bar (air quality, pollens): value on a 0..max scale, clamped
    function levelFraction(value: number | null, max: number) {
        if (value === null || !Number.isFinite(value)) {
            return 0;
        }
        return Math.min(1, Math.max(0, value / max));
    }
    const weatherIconSize = 70;
    const PADDING_LEFT = 7;

    const textIconPaint = new Paint();
    textIconPaint.setTextAlign(Align.CENTER);
    const textPaint = new Paint();
    const indicatorPaint = new Paint();
    const titlesPaint = new Paint();
    const dataPaint = new Paint();

    titlesPaint.fontWeight = 'bold';
    const subtitlesPaint = new Paint();
    // const arcPaint = new Paint();
    // arcPaint.style = Style.STROKE;
    // arcPaint.setTextAlign(Align.CENTER);
    // arcPaint.strokeCap = Cap.ROUND;
    const topViewHeight = 150;
    const currentData = weatherDataService.currentWeatherData;
    const dataToShow: WeatherProps[] = $derived([
        ...new Set(
            $hourlyViewData
                .filter((prop) => currentData.includes(prop))
                .concat($hourlyViewData.indexOf(WeatherProps.iconId) !== -1 ? [WeatherProps.iconId] : [])
                .concat($hourlyViewData.indexOf(WeatherProps.temperature) !== -1 ? [WeatherProps.temperature] : [])
                .concat($hourlyViewData.indexOf(WeatherProps.windBearing) !== -1 ? [WeatherProps.windBearing] : [])
        )
    ]);

    interface Props {
        getDailyPageProps: (item: DailyData) => Pick<Props, 'item' | 'itemIndex' | 'items' | 'startTime'>;
        itemIndex: number;
        items: DailyData[];
        item: DailyData & { hourly: Hourly[]; tides?: Tide[] };
        location: WeatherLocation;
        weatherLocation: WeatherLocation;
        timezone: string;
        startTime: Dayjs;
    }
    // the page shows another day on swipe: item, itemIndex, items and startTime are replaced locally
    let { getDailyPageProps, itemIndex, items, item, location, weatherLocation, timezone, startTime }: Props = $props();

    // modern: the daily row header on top, then each section in a light card
    const modern = $derived($designStyle === 'modern');
    const isCurrentDay = $derived(isSameDay(startTime, Date.now(), timezone));
    const itemsCount = $derived(items.length);

    const last24Data = $derived(
        Object.keys(item.last24 ?? {})
            .map((prop: WeatherProps) => weatherDataService.getItemData(prop, item.last24))
            .filter((data) => !!data)
    );
    const next24Data = $derived([WeatherProps.rainPrecipitation, WeatherProps.snowfall].map((prop: WeatherProps) => weatherDataService.getItemData(prop, item)).filter((data) => !!data));
    let page: NativeViewElementNode<Page>;
    let stackHolder: NativeViewElementNode<StackLayout>;
    let topCanvasView: NativeViewElementNode<CanvasView>;
    // modern card icons, in the data palette
    const dailySections = getDailySections();
    const MODERN_SECTION_COLORS = { hourly: '#378ADD', airQuality: '#97C459', tides: '#0288D1', astronomy: '#EF9F27' };
    // modern: the hourly card switches between the views without changing the setting
    const HOURLY_MODES = ['classic', 'chart', 'windy'];
    const storedHourlyMode = ApplicationSettings.getString(SETTINGS_DAILY_PAGE_HOURLY_MODE, null);
    let pageHourlyMode = $state<string>(HOURLY_MODES.includes(storedHourlyMode) ? storedHourlyMode : null);
    function selectHourlyMode(mode: string) {
        pageHourlyMode = mode;
        ApplicationSettings.setString(SETTINGS_DAILY_PAGE_HOURLY_MODE, mode);
    }
    const shownHourlyMode = $derived((modern && pageHourlyMode) || $hourlyViewMode);
    const hourlyViewHeight = $derived(shownHourlyMode === 'windy' ? computeWindyViewMinHeight($hourlyViewData, $fontScale) : 250 * $fontScale);
    // modern air quality and pollens: two columns of values with a level bar (pollutants with an index scale)
    const INDEXED_POLLUTANTS: string[] = [Pollutants.O3, Pollutants.NO2, Pollutants.PM10, Pollutants.PM25, Pollutants.SO2, Pollutants.CO];
    function isIndexedPollutant(key: string): key is Pollutants {
        return INDEXED_POLLUTANTS.includes(key);
    }
    function levelValue(key: string, value: number, pollutants: boolean) {
        if (!pollutants) {
            return value;
        }
        return isIndexedPollutant(key) ? getPollutantIndex(key, value) : null;
    }
    function levelEntries(polls: Record<string, { value: number; unit: string; color?: string }>, pollutants: boolean) {
        return Object.keys(polls)
            .filter((key) => key !== 'interval')
            .map((key) => {
                const value = levelValue(key, polls[key].value, pollutants);
                const level = levelIndex(value, pollutants ? AQI_THRESHOLDS : POLLEN_THRESHOLDS);
                return {
                    key,
                    title: POLLENS_POLLUTANTS_TITLES[key] ?? key,
                    value: polls[key].value + '',
                    unit: polls[key].unit ?? '',
                    color: level === null ? colorOnSurfaceVariant : MODERN_LEVEL_COLORS[level],
                    fraction: levelFraction(value, 100)
                };
            });
    }
    const { colorOnSurface, colorOnSurfaceVariant, colorOutline } = $derived($colors);
    // "Fair · 38" chip, tinted with the level color
    const aqiLevel = $derived(levelIndex(item.aqi, AQI_THRESHOLDS));
    const aqiColor = $derived(aqiLevel === null ? colorOnSurfaceVariant : MODERN_LEVEL_COLORS[aqiLevel]);
    let animated = $state(iconService.animated);
    // the date of the day is at the top of the page: scrolled a bit, the action bar shows it under the location
    let scrollY = $state(0);
    const dateScrolledOut = $derived(scrollY > $actionBarHeight * $fontScale);

    /** Tides that fall within the current day (start of day → end of day) */
    const dayTides = $derived.by(() => {
        if (!item.tides?.length) return [];
        const start = startTime.startOf('day').valueOf();
        const end = startTime.endOf('day').valueOf();
        return item.tides.filter((tide) => tide.time >= start && tide.time <= end);
    });

    onIconAnimationsChanged((event) => (animated = event.animated));
    onFontScaleChanged(redraw);

    // let canvasView;
    function redraw() {
        topCanvasView?.nativeView?.invalidate();
        stackHolder?.nativeView.eachChild((child) => {
            if (typeof child['invalidate'] === 'function') {
                child['invalidate']();
            }
            return true;
        });
    }
    // fontScale.subscribe(redraw);
    function drawOnCanvas({ canvas }: { canvas: Canvas }) {
        const canvasWidth = canvas.getWidth();
        const canvasHeight = canvas.getHeight();
        const smallItemsToDraw = weatherDataService.getSmallIconsData({ item, type: 'daily' });
        let iconRight = PADDING_LEFT;
        for (let index = 0; index < smallItemsToDraw.length; index++) {
            const smallItem = smallItemsToDraw[index];

            const paint = smallItem.paint || textIconPaint;
            paint.setTextAlign(Align.LEFT);
            paint.setTextSize(smallItem.iconFontSize);
            paint.setColor(smallItem.color || colorOnSurface);
            if (smallItem.customDraw) {
                const result = smallItem.customDraw(canvas, $fontScale, paint, smallItem, iconRight, canvasHeight - 7 - 15 * $fontScale, false);
                iconRight += result;
            } else if (smallItem.icon) {
                canvas.drawText(smallItem.icon, iconRight, canvasHeight - 7, paint);
                iconRight += 24 * $fontScale;
            }
        }
        const centeredItemsToDraw = weatherDataService.getIconsData({ item, filter: [WeatherProps.windBeaufort], type: 'daily' });

        textPaint.setColor(colorOutline);
        canvas.drawLine(0, canvasHeight, canvasWidth, canvasHeight - 1, textPaint);

        const padding = 10;

        const iconsTop = 55 * $fontScale - padding;
        // canvas.translate(26, 0);
        switch ($weatherDataLayout) {
            default:
            case 'default': {
                const iconsLeft = 26;
                centeredItemsToDraw.forEach((smallItem, index) => {
                    const iconX = index * 45 * $fontScale + iconsLeft;
                    const paint = smallItem.paint || textIconPaint;
                    paint.setTextAlign(Align.CENTER);
                    paint.textSize = smallItem.iconFontSize;
                    paint.setColor(smallItem.iconColor || smallItem.color || colorOnSurface);
                    if (smallItem.icon) {
                        canvas.drawText(smallItem.icon, iconX, iconsTop + 20, paint);
                    }
                    if (smallItem.value) {
                        textIconPaint.textSize = 12 * $fontScale;
                        textIconPaint.setColor(smallItem.color || colorOnSurface);
                        canvas.drawText(smallItem.value + '', iconX, iconsTop + 20 + 19 * $fontScale, textIconPaint);
                    }
                    if (smallItem.subvalue) {
                        textIconPaint.textSize = 9 * $fontScale;
                        textIconPaint.setColor(smallItem.color || colorOnSurface);
                        canvas.drawText(smallItem.subvalue + '', iconX, iconsTop + 20 + 30 * $fontScale, textIconPaint);
                    }
                });
                break;
            }
        }

        textPaint.setColor(colorOnSurface);
        textPaint.setTextAlign(Align.LEFT);
        // if (item.temperature) {
        //     textPaint.textSize = 36 * $fontScale;
        //     canvas.drawText(formatWeatherValue(item, 'temperature'), 10, 36 * $fontScale, textPaint);
        // }
        const nString = textAttributedString({
            spans: [
                {
                    fontSize: 17 * $fontScale,
                    color: colorOnSurfaceVariant,
                    text: formatWeatherValue(item, WeatherProps.temperatureMin)
                },
                {
                    fontSize: 20 * $fontScale,
                    color: colorOnSurface,
                    text: ' ' + formatWeatherValue(item, WeatherProps.temperatureMax)
                }
            ]
        });
        const staticLayout = new StaticLayout(nString, textPaint, canvasWidth - 10, LayoutAlignment.ALIGN_NORMAL, 1, 0, false);
        canvas.translate(10, 0);
        staticLayout.draw(canvas);
        canvas.translate(-10, 0);
        new StaticLayout(
            textAttributedString({
                spans: [
                    {
                        text: formatDate(item.time, 'dddd', item.timezone) + '\n',
                        fontSize: 20 * $fontScale
                    },
                    {
                        text: formatDate(item.time, 'LL', item.timezone),
                        fontSize: 16 * $fontScale
                    }
                ]
            }),
            textPaint,
            canvasWidth - 10,
            LayoutAlignment.ALIGN_OPPOSITE,
            1,
            0,
            false
        ).draw(canvas);

        // const smallItemsToDraw = weatherDataService.getSmallIconsData(item);
        // let iconRight = 10;
        // for (let index = 0; index < smallItemsToDraw.length; index++) {
        //     const smallItem = smallItemsToDraw[index];

        //     const paint = smallItem.paint || textIconPaint;
        //     paint.setTextAlign(Align.LEFT);
        //     paint.setTextSize(smallItem.iconFontSize);
        //     paint.setColor(smallItem.color || colorOnSurface);
        //     if (smallItem.customDraw) {
        //         const result = smallItem.customDraw(canvas, $fontScale, paint, smallItem, iconRight, canvasHeight - 7 - 15 * $fontScale, false);
        //         iconRight += result;
        //     } else if (smallItem.icon) {
        //         canvas.drawText(smallItem.icon, iconRight, canvasHeight - 7, paint);
        //         iconRight += 24 * $fontScale;
        //     }
        // }
    }

    function onChartConfigure(chart: CombinedChart): void {
        chart.leftAxis.drawAxisLine = false;
        chart.leftAxis.drawGridLines = false;
        chart.leftAxis.drawLabels = false;
        chart.rightAxis.drawAxisLine = false;
        chart.rightAxis.drawGridLines = false;
        chart.rightAxis.drawLabels = false;
        // modern: the chart keeps its own room for the icons and labels
        if (!modern) {
            chart.setExtraOffsets(0, 40, 0, 10);
        }
    }

    function drawPollOnCanvas(polls, title: string, canvas: Canvas) {
        delete polls['interval'];
        const canvasWidth = canvas.getWidth();
        const canvasHeight = canvas.getHeight();
        let row, col, posX, posY, data;
        canvas.drawText(title, 20, 25 * $fontScale, titlesPaint);

        Object.keys(polls).forEach((pollKey, index) => {
            col = index % 2;
            row = Math.floor(index / 2);
            posX = (col * canvasWidth) / 2 + 25;
            posY = (row * 40 + 50) * $fontScale;
            data = polls[pollKey];
            indicatorPaint.color = data.color;
            canvas.drawCircle(posX + 2, posY + 13, 4, indicatorPaint);
            canvas.drawText(POLLENS_POLLUTANTS_TITLES[pollKey], posX + 20, posY + 11 * $fontScale, dataPaint);
            canvas.drawText(data.value + ' ' + data.unit, posX + 20, posY + 26 * $fontScale, subtitlesPaint);
        });
        drawSectionLine(canvas, canvasWidth, canvasHeight);
    }

    $effect.pre(() => {
        titlesPaint.textSize = (modern ? 15 : 17) * $fontScale;
        titlesPaint.fontWeight = modern ? $accentFontWeight : 'bold';
        subtitlesPaint.textSize = 12 * $fontScale;
        dataPaint.textSize = 14 * $fontScale;
        const fontFamily = textFontFamily($designStyle);
        [titlesPaint, subtitlesPaint, dataPaint].forEach((paint) => paint.setFontFamily(fontFamily));
    });
    // the cards already separate the sections
    function drawSectionLine(canvas: Canvas, canvasWidth: number, canvasHeight: number) {
        if (!modern) {
            canvas.drawLine(0, canvasHeight - 1, canvasWidth, canvasHeight - 1, subtitlesPaint);
        }
    }
    $effect.pre(() => {
        dataPaint.color = colorOnSurface;
        titlesPaint.color = colorOnSurface;
        subtitlesPaint.color = modern ? colorOnSurfaceVariant : colorOutline;
    });
    function drawLast24({ canvas }: { canvas: Canvas }) {
        const canvasWidth = canvas.getWidth();
        const canvasHeight = canvas.getHeight();
        const dx = 25;
        let dy = 40 * $fontScale;
        canvas.drawText(lc('last_24_hours'), dx - 5, 25 * $fontScale, titlesPaint);

        last24Data.forEach((data, index) => {
            dy += index * 30 * $fontScale;
            indicatorPaint.color = data.iconColor;
            canvas.drawCircle(dx + 2, dy + 13, 8, indicatorPaint);
            canvas.drawText(getWeatherDataShortTitle(data.key), dx + 20, dy + 18, dataPaint);
            dataPaint.setTextAlign(Align.RIGHT);
            canvas.drawText(data.value + '', canvasWidth - dx, dy + 18, dataPaint);
            dataPaint.setTextAlign(Align.LEFT);
        });
        drawSectionLine(canvas, canvasWidth, canvasHeight);
    }
    function drawNext24({ canvas }: { canvas: Canvas }) {
        const canvasWidth = canvas.getWidth();
        const canvasHeight = canvas.getHeight();
        const dx = 25;
        let dy = 10 * $fontScale;

        if (last24Data.length > 0) {
            dy = 40 * $fontScale;
            canvas.drawText(lc('next_24_hours'), dx - 5, 25 * $fontScale, titlesPaint);
        }

        next24Data.forEach((data, index) => {
            dy += index * 30 * $fontScale;
            indicatorPaint.color = data.iconColor;
            canvas.drawCircle(dx + 2, dy + 13, 8, indicatorPaint);
            canvas.drawText(getWeatherDataShortTitle(data.key), dx + 20, dy + 18, dataPaint);
            dataPaint.setTextAlign(Align.RIGHT);
            canvas.drawText(data.value + '', canvasWidth - dx, dy + 18, dataPaint);
            dataPaint.setTextAlign(Align.LEFT);
        });
        drawSectionLine(canvas, canvasWidth, canvasHeight);
    }
    function drawPollutants({ canvas }: { canvas: Canvas }) {
        drawPollOnCanvas(item.pollutants, lc('pollutants'), canvas);
    }
    function drawPollens({ canvas }: { canvas: Canvas }) {
        drawPollOnCanvas(item.pollens, lc('pollens'), canvas);
    }

    const showDayDataInCurrent = ApplicationSettings.getBoolean(SETTINGS_SHOW_CURRENT_DAY_DAILY, SHOW_CURRENT_DAY_DAILY);
    const minIndex = showDayDataInCurrent ? 1 : 0;
    // show another day in the same page (swipe and <> buttons)
    function refresh(data: ReturnType<typeof getDailyPageProps>) {
        startTime = data.startTime;
        item = data.item;
        itemIndex = data.itemIndex;
        items = data.items;
        redraw();
    }
    function onSwipe(event: { direction: number }) {
        if (event.direction === 1 && itemIndex > minIndex) {
            refresh(getDailyPageProps(items[itemIndex - 1]));
        } else if (event.direction === 2 && itemIndex < itemsCount - 1) {
            const delta = showDayDataInCurrent && itemIndex === 0 ? 2 : 1;
            refresh(getDailyPageProps(items[itemIndex + delta]));
        }
    }
</script>

<page bind:this={page} actionBarHidden={true}>
    <gridlayout class="pageContent" rows="auto,*" android:paddingBottom={$windowInset.bottom}>
        <scrollview row={1} onscroll={(event) => (scrollY = event.scrollY)}>
            <stacklayout bind:this={stackHolder}>
                {#if modern}
                    <gridlayout onswipe={onSwipe}>
                        <DailyView {animated} fullDate={true} {item} />
                    </gridlayout>
                {:else}
                    <gridlayout columns="*,auto" height={topViewHeight * $fontScale} onswipe={onSwipe}>
                        <canvasview bind:this={topCanvasView} colSpan={2} paddingBottom={10} paddingLeft={10} paddingRight={10} ondraw={drawOnCanvas} />
                        <WeatherIcon
                            {animated}
                            col={1}
                            horizontalAlignment="right"
                            iconData={[item.iconId, item.isDay]}
                            marginBottom={12}
                            size={weatherIconSize * (2 - $fontScale)}
                            verticalAlignment="bottom" />
                    </gridlayout>
                {/if}
                {#if item.hourly && item.hourly.length}
                    <gridlayout class={modern ? 'modernCard' : ''} rows="auto,auto">
                        {#if modern}
                            <!-- title and a view switch (classic list, chart, windy) for this page only, remembered for the next opening -->
                            <ModernCardTitle icon="mdi-clock-outline" iconColor={MODERN_SECTION_COLORS.hourly} title={lc('hourly')}>
                                <gridlayout class="modernSegmented" col={2} columns="auto,auto,auto" verticalAlignment="center">
                                    {#each HOURLY_MODES as mode, index (mode)}
                                        <label
                                            class={shownHourlyMode === mode ? 'modernSegment modernSegmentCompact modernSegmentSelected' : 'modernSegment modernSegmentCompact'}
                                            col={index}
                                            text={lc(mode + '_view')}
                                            ontap={() => selectHourlyMode(mode)} />
                                    {/each}
                                </gridlayout>
                            </ModernCardTitle>
                        {/if}
                        {#if shownHourlyMode === 'chart'}
                            <HourlyChartView
                                barWidth={1}
                                borderBottomColor={colorOutline}
                                borderBottomWidth={modern ? 0 : 1}
                                {dataToShow}
                                fixedBarScale={false}
                                height={hourlyViewHeight}
                                hourly={item.hourly}
                                {onChartConfigure}
                                rightAxisSuggestedMaximum={8}
                                row={1}
                                showCurrentTimeLimitLine={false}
                                showDayLabels={false}
                                startTime={isCurrentDay ? Date.now() : undefined}
                                temperatureLineWidth={3}
                                visibility={item.hourly.length > 0 ? 'visible' : 'collapsed'} />
                        {:else if shownHourlyMode === 'windy'}
                            <WindyView {dataToShow} height={hourlyViewHeight} items={item.hourly} row={1} />
                        {:else}
                            <HourlyView height={hourlyViewHeight} items={item.hourly} row={1} />
                        {/if}
                    </gridlayout>
                {/if}
                {#if modern}
                    {#if last24Data.length > 0 || next24Data.length > 0}
                        <stacklayout class="modernCard" paddingBottom={8}>
                            {#each [{ title: lc('last_24_hours'), rows: last24Data, icon: 'mdi-history' }, { title: lc('next_24_hours'), rows: next24Data, icon: 'mdi-clock-outline' }] as section (section.title)}
                                {#if section.rows.length > 0}
                                    <ModernCardTitle icon={section.icon} iconColor={MODERN_SECTION_COLORS.hourly} title={section.title} />
                                    {#each section.rows as data (data.key)}
                                        <gridlayout class="modernKeyValue" columns="auto,*,auto">
                                            <absolutelayout backgroundColor={data.iconColor || data.color} borderRadius={4} height={8} marginRight={10} verticalAlignment="center" width={8} />
                                            <label class="modernSubtitle" col={1} text={getWeatherDataShortTitle(data.key)} verticalAlignment="center" />
                                            <label class="modernTitle modernStrong" col={2} text={data.value + ''} verticalAlignment="center" />
                                        </gridlayout>
                                    {/each}
                                {/if}
                            {/each}
                        </stacklayout>
                    {/if}
                    {#each [{ polls: item.pollutants, title: lc('air_quality'), pollutants: true, icon: 'mdi-leaf' }, { polls: item.pollens, title: lc('pollens'), pollutants: false, icon: 'mdi-flower' }] as levels (levels.title)}
                        {#if levels.polls}
                            <stacklayout class="modernCard" paddingBottom={10}>
                                <ModernCardTitle icon={levels.icon} iconColor={MODERN_SECTION_COLORS.airQuality} title={levels.title}>
                                    <label
                                        class="modernChip modernStrong"
                                        backgroundColor={new Color(aqiColor).setAlpha(40).hex}
                                        col={2}
                                        color={mixColors(aqiColor, colorOnSurface, 0.35)}
                                        text={(aqiLevel === null ? '' : lc(AQI_LEVEL_KEYS[aqiLevel]) + ' · ') + item.aqi}
                                        verticalAlignment="center"
                                        visibility={levels.pollutants && Number.isFinite(item.aqi) ? 'visible' : 'collapse'} />
                                </ModernCardTitle>
                                <gridlayout
                                    columns="*,*"
                                    padding="2 10 0 16"
                                    rows={Array(Math.ceil(levelEntries(levels.polls, levels.pollutants).length / 2))
                                        .fill('auto')
                                        .join(',')}>
                                    {#each levelEntries(levels.polls, levels.pollutants) as entry, index (entry.key)}
                                        <stacklayout col={index % 2} padding="6 6 6 0" row={Math.floor(index / 2)}>
                                            <gridlayout columns="*,auto,auto">
                                                <label class="modernSubtitle modernEllipsis" text={entry.title} verticalAlignment="bottom" />
                                                <label class="modernTitle modernStrong" col={1} marginLeft={4} text={entry.value} verticalAlignment="bottom" />
                                                <label class="modernSubtitle" col={2} marginLeft={3} text={entry.unit} verticalAlignment="bottom" />
                                            </gridlayout>
                                            <gridlayout
                                                class="modernLevelTrack"
                                                columns={`${Math.round(Math.max(entry.fraction, 0.02) * 1000)}*,${Math.round((1 - Math.max(entry.fraction, 0.02)) * 1000)}*`}>
                                                <absolutelayout class="modernLevelFill" backgroundColor={entry.color} />
                                            </gridlayout>
                                        </stacklayout>
                                    {/each}
                                </gridlayout>
                            </stacklayout>
                        {/if}
                    {/each}
                {:else}
                    {#if last24Data.length > 0 || next24Data.length > 0}
                        <stacklayout>
                            {#if last24Data.length > 0}
                                <canvasview height={Math.ceil(last24Data.length * 30 + 45) * $fontScale} ondraw={drawLast24} />
                            {/if}
                            {#if next24Data.length > 0}
                                <canvasview height={Math.ceil(next24Data.length * 30 + (last24Data.length > 0 ? 45 : 15)) * $fontScale} ondraw={drawNext24} />
                            {/if}
                        </stacklayout>
                    {/if}

                    {#if item.pollutants}
                        <canvasview height={Math.ceil((Object.keys(item.pollutants).length / 2) * 40 + 55) * $fontScale} ondraw={drawPollutants} />
                    {/if}

                    {#if item.pollens}
                        <canvasview height={Math.ceil((Object.keys(item.pollens).length / 2) * 40 + 55) * $fontScale} ondraw={drawPollens} />
                    {/if}
                {/if}
                {#if dayTides.length > 0}
                    <stacklayout class={modern ? 'modernCard' : ''}>
                        {#if modern}
                            <ModernCardTitle icon="mdi-waves" iconColor={MODERN_SECTION_COLORS.tides} title={lc('tides')} />
                        {:else}
                            <label color="#0288d1" fontSize={17} fontWeight="bold" padding={10} text={lc('tides')} />
                        {/if}
                        <TidesChartView {startTime} tides={dayTides} {timezone} />
                        {#if weatherLocation?.providerMarine === 'openmeteo'}
                            <label class={modern ? 'modernSubtitle' : ''} color={colorOnSurfaceVariant} fontSize={12} margin="2 10 10 10" text={lc('tides_msl_warning')} textWrap={true} />
                        {/if}
                    </stacklayout>
                {/if}
                {#each dailySections as section (section.id)}
                    {#await section.component() then { default: SectionComponent }}
                        <SectionComponent {isCurrentDay} {timezone} {weatherLocation} />
                    {/await}
                {/each}
                <stacklayout class={modern ? 'modernCard' : ''}>
                    {#if modern}
                        <ModernCardTitle icon="mdi-theme-light-dark" iconColor={MODERN_SECTION_COLORS.astronomy} title={lc('sun_and_moon')} />
                    {:else}
                        <label color="#ffa500" fontSize={17} fontWeight="bold" padding={10} text={lc('astronomy')} />
                    {/if}
                    <AstronomyView {isCurrentDay} {location} selectableDate={false} startTime={isCurrentDay ? dayjs() : startTime} {timezone} />
                </stacklayout>
            </stacklayout>
        </scrollview>
        <CActionBar titleProps={{ visibility: 'visible' }} onswipe={onSwipe}>
            {#snippet subtitle()}<span fontWeight={$accentFontWeight} text={weatherLocation && weatherLocation.name} />{/snippet}
            {#snippet subtitle2()}<span color={colorOutline} fontSize={12} fontWeight="normal" text={dateScrolledOut && item?.time ? '\n' + formatDate(item.time, 'dddd LL', timezone) : ''} />{/snippet}
            {#if modern}
                <!-- previous / next day, like swiping the header -->
                <mdbutton class="actionBarButton" isEnabled={itemIndex > minIndex} text="mdi-chevron-left" variant="text" ontap={() => onSwipe({ direction: 1 })} />
                <mdbutton class="actionBarButton" isEnabled={itemIndex < itemsCount - 1} text="mdi-chevron-right" variant="text" ontap={() => onSwipe({ direction: 2 })} />
            {/if}
        </CActionBar>
    </gridlayout>
</page>
