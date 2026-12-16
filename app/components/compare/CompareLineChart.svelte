<script lang="ts">
    import { Align, FontMetrics, Paint } from '@nativescript-community/ui-canvas';
    import { CombinedChart } from '@nativescript-community/ui-chart';
    import { ScatterShape } from '@nativescript-community/ui-chart/charts/ScatterChart';
    import { XAxisPosition } from '@nativescript-community/ui-chart/components/XAxis';
    import { BarData } from '@nativescript-community/ui-chart/data/BarData';
    import { BarDataSet } from '@nativescript-community/ui-chart/data/BarDataSet';
    import { BarLineScatterCandleBubbleDataSet } from '@nativescript-community/ui-chart/data/BarLineScatterCandleBubbleDataSet';
    import { CombinedData } from '@nativescript-community/ui-chart/data/CombinedData';
    import { Entry } from '@nativescript-community/ui-chart/data/Entry';
    import { LineData } from '@nativescript-community/ui-chart/data/LineData';
    import { LineDataSet, Mode } from '@nativescript-community/ui-chart/data/LineDataSet';
    import { ScatterData } from '@nativescript-community/ui-chart/data/ScatterData';
    import { ScatterDataSet } from '@nativescript-community/ui-chart/data/ScatterDataSet';
    import { Highlight } from '@nativescript-community/ui-chart/highlight/Highlight';
    import { Application, ApplicationSettings, ObservableArray, OrientationChangedEventData } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { untrack } from 'svelte';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CHARTS_PORTRAIT_FULLSCREEN } from '~/helpers/constants';
    import { FavoriteLocation } from '~/helpers/favorites';
    import { formatDate, formatTime, getLocalTime, lc } from '~/helpers/locale';
    import type { DailyData, Hourly, WeatherData } from '~/services/providers/weather';
    import { type WeatherProps, convertWeatherValueToUnit, getWeatherDataIcon, getWeatherDataTitle, propToUnit } from '~/services/weatherData';
    import ModernCardTitle from '~/components/common/ModernCardTitle.svelte';
    import { colors, designStyle, fontScale, fonts, screenWidthDips } from '~/variables';
    import { modernDataColor, styledDataIcon } from '~/utils/design/designStyle';
    import { nightSpans } from '~/utils/charts/chartLabels';
    import type { HighlightCardContent } from '~/utils/charts/chartDraw';
    import BaseChart from '~/components/common/BaseChart.svelte';
    import { isLandscape } from '~/utils/ui';

    // compare chart highlight: the value of each model at the touched time, highest first
    function highlightRows<Tint>(models: { name: string; color: Tint; value: number }[], unit: string) {
        return models
            .filter((model) => Number.isFinite(model.value))
            .sort((first, second) => second.value - first.value)
            .map(({ color, name, value }) => ({ name, color, text: Math.round(value * 10) / 10 + unit }));
    }

    const labelPaint = new Paint();
    labelPaint.textSize = 13;
    labelPaint.setTextAlign(Align.CENTER);
    const mFontMetricsBuffer = new FontMetrics();

    const LINE_WIDTH = 2;
    // modern: smoother and a bit thicker lines, light night shading, the now line in the hourly chart color
    const MODERN_LINE_WIDTH = 2.5;

    interface Item {
        weatherData: { weatherData: WeatherData; model: { id: string; name: string; subtitle: string; color: string } }[];
        forecast: string;
        chartType: 'linechart' | 'scatterchart' | 'barchart';
        id: WeatherProps;
        timestamp: number;
        hidden: string[];
    }
    interface Props {
        item: Item;
        screenOrientation?: string;
        weatherLocation: FavoriteLocation;
        // modern: the page model chips are the legend, and the chart can fill the page
        fullscreen?: boolean;
        onFullscreen?: () => void;
        [key: string]: any;
    }
    const { item, screenOrientation = null, weatherLocation, fullscreen = false, onFullscreen = null, ...rest }: Props = $props();
    const { colorPrimary } = $derived($colors);
    const modern = $derived($designStyle === 'modern');
    const dataIcon = $derived(styledDataIcon($designStyle, getWeatherDataIcon(item.id)));
    const timezone = $derived(weatherLocation.timezone);
    let chartHeight = $state<number>();
    $effect(() => {
        chartHeight = !fullscreen && !screenOrientation && !ApplicationSettings.getBoolean('charts_portrait_fullscreen', CHARTS_PORTRAIT_FULLSCREEN) ? screenWidthDips : undefined;
    });

    let chartView = $state.raw<NativeViewElementNode<CombinedChart>>();
    let chartInitialized = false;

    // we need a factor cause using timestamp means
    // using 64bit data which canvas does not support (android Matrix specifically)
    const legends = new ObservableArray([]);
    // modern: plain copy of the legends for the chips under the chart (an ObservableArray is not reactive)
    let legendChips = $state.raw([]);
    const updateLegendChips = () => (legendChips = Array.from({ length: legends.length }, (unused, index) => legends.getItem(index)));
    let lastKey: string;
    let globalStartTimestamp = $state(Number.MAX_SAFE_INTEGER);
    let nightRanges = $state.raw<{ from: number; to: number }[]>([]);
    let nowHours = $state<number>(null);
    const lineWidth = $derived(modern ? MODERN_LINE_WIDTH : LINE_WIDTH);
    let maxDatalength = 0;
    function updateLineChart(item: Item) {
        const key = item.id + item.forecast + item.timestamp;
        if (key === lastKey) {
            return;
        }
        try {
            const { weatherData, ...others } = item;
            lastKey = key;
            const chart = chartView?.nativeView;
            if (chart) {
                const xAxis = chart.xAxis;
                const { leftAxis, rightAxis } = chart;
                if (!chartInitialized) {
                    chartInitialized = true;

                    chart.minOffset = 0;
                    // chart.highlightFullBarEnabled = false;
                    chart.autoScaleMinMaxEnabled = true;
                    chart.clipDataToContent = true;
                    chart.pinchZoomEnabled = true;
                    chart.dragEnabled = true;
                    // chart.highlightsFilterByAxis = false;
                    chart.scaleXEnabled = true;
                    chart.scaleYEnabled = false;
                    // chart.highlightPerTapEnabled = true;
                    // chart.highlightPerDragEnabled = true;
                    chart.setExtraOffsets(0, 0, 0, 0);
                    xAxis.enabled = true;
                    xAxis.labelTextAlign = Align.CENTER;
                    xAxis.ensureLastLabel = true;
                    xAxis.position = XAxisPosition.BOTTOM;

                    leftAxis.spaceBottom = rightAxis.spaceBottom = 5;
                    leftAxis.spaceTop = rightAxis.spaceTop = 5;
                } else {
                    chart.resetZoom();
                }

                if (modern) {
                    leftAxis.drawAxisLine = false;
                }
                const newLegends = [];
                if (item.forecast === 'hourly') {
                    xAxis.forcedInterval = 1;

                    xAxis.valueFormatter = {
                        getAxisLabel: (value, axis) => {
                            const date = getLocalTime(globalStartTimestamp + value * 3600 * 1000, timezone);
                            // if (date.get('m') === 0) {
                            if (date.get('h') === 0) {
                                return formatDate(date.valueOf(), 'ddd\nDD/MM', timezone);
                            } else if (date.get('h') % 4 === 0) {
                                return formatTime(date.valueOf(), 'HH', timezone);
                            }
                            // }
                        }
                    };
                } else {
                    xAxis.forcedInterval = 24;
                    xAxis.valueFormatter = {
                        getAxisLabel: (value, axis) => formatDate(getLocalTime(globalStartTimestamp + value * 3600 * 1000, timezone), 'DD/MM', timezone)
                    };
                }

                const chartType = item.chartType;
                const data = new CombinedData();
                const scatterSets: ScatterDataSet[] = [];
                const barSets: BarDataSet[] = [];
                const lineSets: LineDataSet[] = [];
                maxDatalength = 0;
                let xAxisMaximum = -1;
                const dataSets = item.weatherData
                    .map((wData) => {
                        const key = item.id;
                        const sourceData = item.forecast === 'hourly' ? wData.weatherData.hourly : wData.weatherData.daily.data;
                        if (sourceData.length === 0) {
                            return;
                        }
                        const startTimestamp = sourceData[0]?.time;
                        const data = sourceData.map((source: DailyData | Hourly) => ({
                            ...source,
                            deltaHours: (source.time - startTimestamp) / (3600 * 1000),
                            [key]: convertWeatherValueToUnit(source, key, { round: false })[0]
                        }));
                        maxDatalength = Math.max(maxDatalength, data.length);
                        xAxisMaximum = Math.max(xAxisMaximum, data[data.length - 1].deltaHours);
                        globalStartTimestamp = Math.min(globalStartTimestamp, startTimestamp);
                        const color = wData.model.color;
                        const enabled = item.hidden.indexOf(wData.model.id) === -1;
                        newLegends.push({
                            name: wData.model.name,
                            subtitle: wData.model.subtitle,
                            id: wData.model.id,
                            enabled,
                            color
                        });
                        let set: BarLineScatterCandleBubbleDataSet<any>;
                        switch (chartType) {
                            case 'scatterchart': {
                                const scatterDataSet = (set = new ScatterDataSet(data, wData.model.id, 'deltaHours', key));
                                scatterDataSet.scatterShape = ScatterShape.CIRCLE;
                                scatterDataSet.drawIconsEnabled = enabled;
                                scatterDataSet.scatterShapeSize = enabled ? 4 : 0;
                                scatterSets.push(scatterDataSet);
                                break;
                            }
                            case 'barchart': {
                                const barDataSet = (set = new BarDataSet(data, wData.model.id, 'deltaHours', key));
                                barDataSet.visible = enabled;
                                barSets.push(barDataSet);
                                break;
                            }
                            case 'linechart':
                            default: {
                                {
                                    const lineDataSet = (set = new LineDataSet(data, wData.model.id, 'deltaHours', key));
                                    lineDataSet.lineWidth = enabled ? lineWidth : 0;
                                    if (modern) {
                                        lineDataSet.mode = Mode.CUBIC_BEZIER;
                                    }
                                    lineSets.push(lineDataSet);
                                    break;
                                }
                            }
                        }
                        set['modelId'] = wData.model.id;
                        set.color = color;
                        set.highlightColor = colorPrimary;
                        return set;
                    })
                    .filter((set) => !!set);
                if (!screenOrientation && Application.orientation() !== 'landscape') {
                    chart.setScale(10 / (screenWidthDips / maxDatalength), 1);
                }
                xAxis.axisMinimum = -1.5;
                xAxis.axisMaximum = xAxisMaximum + 1.5;
                legends.splice(0, legends.length, ...newLegends);
                updateLegendChips();
                // DEV_LOG && console.log('legends', JSON.stringify(legends));
                switch (chartType) {
                    case 'scatterchart':
                        data.scatterData = new ScatterData(scatterSets);
                        break;
                    case 'barchart':
                        const barData = new BarData(barSets);
                        const nbDataSets = barSets.length;
                        const groupSpace = 0.3 / nbDataSets;
                        const barSpace = 0.01; // x2 dataset
                        const barWidth = (1 - groupSpace - barSpace * nbDataSets) / nbDataSets;
                        // (0.45 + 0.02) * 2 + 0.06 = 1.00 -> interval per "group"
                        barData.barWidth = barWidth;
                        barData.groupBars(0, groupSpace, barSpace, true, true); // start at x = 0
                        // DEV_LOG && console.log('create barData', nbDataSets, barWidth, barSpace, groupSpace);
                        data.barData = barData;
                        break;
                    default:
                        data.lineData = new LineData(lineSets);
                        break;
                }

                // night shading from the first model hours (all models share the location)
                const firstHourly = item.forecast === 'hourly' && modern ? item.weatherData[0]?.weatherData.hourly : null;
                nightRanges = firstHourly ? nightSpans(firstHourly.map((hour) => ({ hours: (hour.time - globalStartTimestamp) / (3600 * 1000), isDay: hour.isDay }))) : [];
                nowHours = (Date.now() - globalStartTimestamp) / (3600 * 1000);

                chart.data = data;
                // DEV_LOG && console.log('set combined data');
                chart.data.notifyDataChanged();
                chart.notifyDataSetChanged();
            }
        } catch (error) {
            showError(error);
        }
    }
    $effect(() => {
        if (chartView) {
            const current = item;
            untrack(() => updateLineChart(current));
        }
    });

    function redraw() {
        labelPaint.textSize = 10 * $fontScale;
        labelPaint.getFontMetrics(mFontMetricsBuffer);
        chartView?.nativeView.invalidate();
    }
    $effect(() => {
        void $fontScale;
        untrack(redraw);
    });

    function toggleLegend(legendItem, event) {
        try {
            legendItem.enabled = !legendItem.enabled;
            const index = legends.findIndex((legend) => legend.id === legendItem.id);
            const hiddenIndex = item.hidden.indexOf(legendItem.id);
            if (hiddenIndex >= 0 && legendItem.enabled) {
                item.hidden.splice(hiddenIndex, 1);
            } else if (hiddenIndex === -1 && !legendItem.enabled) {
                item.hidden.push(legendItem.id);
            }
            if (index >= 0) {
                const chart = chartView?.nativeView;
                if (chart) {
                    const enabled = legendItem.enabled;
                    const set = chart.data.getDataSetByLabel(legendItem.id, false);
                    if (set instanceof ScatterDataSet) {
                        set.scatterShapeSize = enabled ? 4 : 0;
                    } else if (set instanceof BarDataSet) {
                        set.visible = enabled;
                    } else if (set instanceof LineDataSet) {
                        set.lineWidth = enabled ? lineWidth : 0;
                    }
                    chart.invalidate();
                }
                legends.setItem(index, legendItem);
                updateLegendChips();
            }
        } catch (error) {
            showError(error);
        }
    }
    export function toggleModel(modelId: string) {
        const legendItem = legends.find((legend) => legend.id === modelId);
        if (legendItem) {
            toggleLegend(legendItem, null);
        }
    }
    function getUnit(prop) {
        const result = propToUnit(prop);
        return typeof result === 'function' ? result() : result;
    }
    // the value of each model at the highlighted time (highest first)
    function highlightCard(highlights: Highlight[], chart: CombinedChart): HighlightCardContent {
        const rows = highlightRows(
            highlights.map((highlight) => {
                const set = chart.data.getDataSetByHighlight(highlight);
                const model = item.weatherData.find((data) => data.model.id === set['modelId'])?.model;
                return { name: model?.subtitle || model?.name || set['modelId'], color: set.color, value: highlight.entry?.[item.id] ?? highlight.y };
            }),
            getUnit(item.id) || ''
        );
        const timestamp = globalStartTimestamp + highlights[0].x * 3600 * 1000;
        const title =
            item.forecast === 'hourly' ? formatDate(timestamp, 'ddd', timezone) + ' ' + formatTime(timestamp, undefined, timezone) : formatDate(timestamp, 'ddd DD/MM', timezone);
        return { title, rows };
    }
    let chartNeedsZoomUpdate = false;
    function onOrientationChanged(event: OrientationChangedEventData) {
        const chart = chartView?.nativeElement;
        if (!chart) {
            return;
        }
        const landscape = isLandscape(event.newValue);
        chartHeight = !fullscreen && !landscape && !ApplicationSettings.getBoolean('charts_portrait_fullscreen', CHARTS_PORTRAIT_FULLSCREEN) ? screenWidthDips : undefined;
        chartNeedsZoomUpdate = true;
    }
    function onLayoutChanged(chart: CombinedChart) {
        chart.once('postDraw', () => {
            //use a timeout to ensure we are called after chart layout changed was called
            // setTimeout(() => {
            // DEV_LOG && console.log('onLayoutChanged', chartNeedsZoomUpdate, screenOrientation, Application.orientation());
            if (chartNeedsZoomUpdate) {
                chartNeedsZoomUpdate = false;
                chart.highlight(null);
                if (screenOrientation || Application.orientation() === 'landscape') {
                    chart.resetZoom();
                } else {
                    chart.setScale(10 / (screenWidthDips / maxDatalength), 1);
                }
                if (__IOS__) {
                    // On iOS calling setNeedsDisplay from drawRect does not seem to work so let s timeout
                    setTimeout(() => {
                        chart.invalidate();
                    }, 0);
                } else {
                    chart.invalidate();
                }
            }
            // }, 0);
        });
    }
    $effect(() => {
        Application.on(Application.orientationChangedEvent, onOrientationChanged);
        return () => Application.off(Application.orientationChangedEvent, onOrientationChanged);
    });
</script>

<gridlayout rows="auto,*,auto" {...rest}>
    {#if modern}
        <!-- data icon and title, then the fullscreen button -->
        <ModernCardTitle
            icon={dataIcon?.icon}
            iconColor={modernDataColor(item.id)}
            iconFontFamily={$fonts[dataIcon?.fontFamily]}
            paddingRight={4}
            title={`${getWeatherDataTitle(item.id)} ${getUnit(item.id) || ''}`}>
            <mdbutton class="actionBarButton" col={2} text={fullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'} variant="text" verticalAlignment="center" ontap={() => onFullscreen?.()} />
        </ModernCardTitle>
    {:else}
        <label class="sectionHeader" paddingTop={10} text={`${getWeatherDataTitle(item.id)} ${getUnit(item.id) || ''} (${lc(item.forecast)})`} />
    {/if}

    <!-- horizontal pans only: vertical moves fail fast to let the page scroll -->
    <BaseChart
        height={chartHeight}
        {highlightCard}
        highlightFilter={(set) => item.hidden.indexOf(set['modelId']) === -1}
        {nightRanges}
        {nowHours}
        {onLayoutChanged}
        panGestureOptions={{
            activeOffsetXStart: -10,
            activeOffsetXEnd: 10,
            failOffsetYStart: -10,
            failOffsetYEnd: 10
        }}
        row={1}
        startTimestamp={globalStartTimestamp}
        {timezone}
        verticalAlignment={chartHeight ? 'center' : 'stretch'}
        bind:chartView />
    <!-- one chip per compared model, a tap shows / hides it in the chart -->
    <scrollview orientation="horizontal" row={2}>
        <stacklayout orientation="horizontal" padding="4 11 8 11">
            {#each legendChips as legend (legend.id)}
                <label
                    class={modern ? 'modernChip' : null}
                    borderColor={legend.color}
                    borderRadius={15}
                    borderWidth={1}
                    margin={3}
                    opacity={legend.enabled ? 1 : 0.45}
                    padding="5 12 5 12"
                    verticalAlignment="center"
                    ontap={() => toggleLegend(legend, null)}>
                    <cspan color={legend.color} fontFamily={$fonts.mdi} fontSize={10 * $fontScale} text="mdi-circle" />
                    <cspan text={' ' + (legend.subtitle || legend.name)} />
                </label>
            {/each}
        </stacklayout>
    </scrollview>
</gridlayout>
