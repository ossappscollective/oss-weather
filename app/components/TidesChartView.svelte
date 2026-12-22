<script lang="ts">
    import { Align, Canvas, Paint } from '@nativescript-community/ui-canvas';
    import { CombinedChart } from '@nativescript-community/ui-chart';
    import { AxisBase } from '@nativescript-community/ui-chart/components/AxisBase';
    import { AxisDependency } from '@nativescript-community/ui-chart/components/YAxis';
    import { XAxisPosition } from '@nativescript-community/ui-chart/components/XAxis';
    import { CombinedData } from '@nativescript-community/ui-chart/data/CombinedData';
    import { LineData } from '@nativescript-community/ui-chart/data/LineData';
    import { LineDataSet, Mode } from '@nativescript-community/ui-chart/data/LineDataSet';
    import { ValueFormatter } from '@nativescript-community/ui-chart/formatter/ValueFormatter';
    import type { Highlight } from '@nativescript-community/ui-chart/highlight/Highlight';
    import { Color } from '@nativescript/core';
    import BaseChart from '~/components/common/BaseChart.svelte';
    import type { HighlightCardContent } from '~/utils/charts/chartDraw';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { formatTime, getStartOfDay, lc } from '~/helpers/locale';
    import { modernColors } from '~/helpers/modernTheme';
    import type { Tide } from '~/services/providers/weather';
    import { colors, designStyle, fontScale, onFontScaleChanged, onUnitsChanged, unitsSettings } from '~/variables';
    import { formatValueToUnit } from '~/helpers/formatter';
    import { onThemeChanged } from '~/helpers/theme';
    import { UNITS, UNIT_FAMILIES } from '~/helpers/units';
    import { DAY_X, MINUTES_PER_X, labelPlacement, tideAtX, tideChartData, tideX } from './TidesChart';
    import { untrack } from 'svelte';
    import { get } from 'svelte/store';

    // digits: 10 for 1 decimal, 100 for 2
    function formatHeight(height: number, digits: number) {
        return formatValueToUnit(height, unitsSettings[UNIT_FAMILIES.Distance], UNITS.Meters, { digits });
    }

    class MetersFormatter extends ValueFormatter {
        getFormattedValue(value: number) {
            return formatHeight(value, 100);
        }
    }

    const labelPaint = new Paint();
    labelPaint.setTextAlign(Align.CENTER);
    const underwaterPaint = new Paint();
    const seaLevelPaint = new Paint();
    const HIGH_COLOR = '#0288d1';
    const LOW_COLOR = '#80cbc4';
    import type { Dayjs } from 'dayjs';

    const { tides = [], startTime, timezone, ...rest }: { tides?: Tide[]; startTime: Dayjs; timezone: string; [key: string]: any } = $props();

    const { colorOnSurface } = $derived($colors);
    const modern = $derived($designStyle === 'modern');

    let chartView = $state.raw<NativeViewElementNode<CombinedChart>>();
    let chartInitialized = false;

    function updateTheme() {
        // below the sea level the curve and its fill are dimmed by the card color, like below the horizon in the astronomy chart
        underwaterPaint.color = $designStyle === 'modern' ? new Color(get(modernColors).colorModernCard).setAlpha(150) : new Color($colors.colorBackground).setAlpha(120);
        seaLevelPaint.color = new Color($colors.colorOnSurface).setAlpha($designStyle === 'modern' ? 60 : 150);
        seaLevelPaint.strokeWidth = 1;
    }
    updateTheme();

    onThemeChanged(() => {
        updateTheme();
        const chart = chartView?.nativeView;
        if (chart) {
            const newColor = $colors.colorOnSurface;
            chart.leftAxis.textColor = chart.xAxis.textColor = newColor;
            const dataSets = chart.data?.dataSets;
            if (dataSets) {
                dataSets.forEach((dataSet) => {
                    if (dataSet.drawValuesEnabled) {
                        dataSet.valueTextColor = newColor;
                    }
                });
                chart.invalidate();
            }
        }
    });

    onUnitsChanged(() => chartView?.nativeView?.invalidate());
    onFontScaleChanged(() => {
        chartView?.nativeView?.invalidate();
    });

    function getComputeStartTime() {
        return getStartOfDay(startTime, timezone);
    }

    function updateChartData() {
        if (!chartView || !tides.length) {
            return;
        }

        const chart = chartView.nativeView;
        const { axisMaximum, axisMinimum, line, points } = tideChartData(tides, getComputeStartTime().valueOf());

        if (!chartInitialized) {
            chartInitialized = true;

            const leftAxis = chart.leftAxis;
            const xAxis = chart.xAxis;

            leftAxis.textColor = xAxis.textColor = colorOnSurface;
            if (modern) {
                xAxis.textColor = $colors.colorOnSurfaceVariant;
                xAxis.textSize = 11 * $fontScale;
            }
            chart.setExtraOffsets(0, 10, 0, 40);
            chart.minOffset = 0;
            // the values are only drawn when the chart shows fewer points than this: the curve has one every 10 minutes
            chart.maxVisibleValueCount = 10000;
            chart.clipDataToContent = false;
            leftAxis.drawLabels = false;
            leftAxis.drawGridLines = false;
            leftAxis.drawAxisLine = false;

            xAxis.position = XAxisPosition.BOTTOM_INSIDE;
            xAxis.drawAxisLine = false;
            xAxis.drawGridLines = false;
            xAxis.ensureVisible = true;
            xAxis.labelTextAlign = Align.CENTER;
            xAxis.drawLabels = true;
            xAxis.forcedInterval = 24;
            xAxis.axisMinimum = 0;
            xAxis.axisMaximum = DAY_X;
            xAxis.valueFormatter = {
                getAxisLabel(value: any, axis: AxisBase) {
                    const time = getComputeStartTime()
                        .add(value * MINUTES_PER_X, 'minutes')
                        .valueOf();
                    // modern: hours only, like the hourly chart
                    return formatTime(time, modern ? 'HH' : undefined, timezone);
                }
            };

            // the curve, filled down to the sea level
            const curveSet = new LineDataSet(line, 'tides', 'x', 'y');
            curveSet.fillFormatter = {
                getFillLinePosition: (dataSet, dataProvider) => 0
            };
            curveSet.fillColor = HIGH_COLOR;
            curveSet.color = HIGH_COLOR;
            curveSet.fillAlpha = 50;
            curveSet.drawFilledEnabled = true;
            curveSet.lineWidth = 3;
            curveSet.mode = Mode.LINEAR;
            curveSet.drawCirclesEnabled = false;
            curveSet.drawValuesEnabled = false;

            // the tides: a point and the height of each
            const tidesSet = new LineDataSet(points, 'extremes', 'x', 'y');
            tidesSet.lineWidth = 0;
            tidesSet.color = HIGH_COLOR;
            tidesSet.drawCirclesEnabled = true;
            tidesSet.circleRadius = 5;
            tidesSet.drawValuesEnabled = true;
            tidesSet.valueTextSize = 11 * $fontScale;
            tidesSet.valueTextColor = colorOnSurface;
            tidesSet.valueFormatter = new MetersFormatter();

            const data = new CombinedData();
            data.lineData = new LineData([curveSet, tidesSet]);
            chart.data = data;
        } else {
            const lineData = chart.lineData;
            lineData.getDataSetByIndex(0).values = line;
            lineData.getDataSetByIndex(1).values = points;
            lineData.dataSets.forEach((dataSet) => dataSet.notifyDataSetChanged());
            chart.data.notifyDataChanged();
        }
        chart.leftAxis.axisMinimum = axisMinimum;
        chart.leftAxis.axisMaximum = axisMaximum;
        chart.notifyDataSetChanged();
        chart.invalidate();
    }

    $effect(() => {
        if (chartView) {
            void tides;
            void startTime;
            untrack(updateChartData);
        }
    });

    function highlightCard(highlights: Highlight[], chart: CombinedChart): HighlightCardContent {
        const highlightX = highlights[0].x;
        const time = getComputeStartTime()
            .add(highlightX * MINUTES_PER_X, 'minutes')
            .valueOf();
        const tide = tideAtX(tides, getComputeStartTime().valueOf(), highlightX);
        if (tide) {
            const isHigh = tide.type === 'high';
            return {
                title: formatTime(tide.time, undefined, timezone),
                rows: [
                    { name: lc(isHigh ? 'tide_high' : 'tide_low'), color: isHigh ? HIGH_COLOR : LOW_COLOR, text: formatHeight(tide.height, 100), extra: tide.coef != null ? `(${tide.coef})` : undefined }
                ]
            };
        }
        return { title: formatTime(time, undefined, timezone), rows: [{ name: lc('tides'), color: HIGH_COLOR, text: formatHeight(highlights[0].entry['y'], 100) }] };
    }

    // the curve only is highlighted: its points are every 10 minutes
    function isCurve(dataSet) {
        return dataSet.label === 'tides';
    }

    // the height of a tide at the start or the end of the day stays in the chart
    const customRenderer = {
        drawValue(canvas: Canvas, chart: CombinedChart, dataSet, dataSetIndex: number, entry, entryIndex: number, valueText: string, posX: number, posY: number, color: string | Color, paint: Paint) {
            const content = chart.viewPortHandler.contentRect;
            const halfWidth = paint.measureText(valueText) / 2;
            paint.setColor(color);
            canvas.drawText(valueText, Math.min(Math.max(posX, content.left + halfWidth), content.right - halfWidth), posY, paint);
        }
    };

    // under the sea level over the curve, and the time and the height of each tide under the chart
    function drawSeaLevel(canvas: Canvas, chart: CombinedChart) {
        const content = chart.viewPortHandler.contentRect;
        const seaLevelY = chart.getTransformer(AxisDependency.LEFT).getPixelForValues(0, 0).y;
        if (seaLevelY < content.bottom) {
            canvas.drawRect(content.left, Math.max(seaLevelY, content.top), content.right, content.bottom, underwaterPaint);
        }
        canvas.drawLine(content.left, seaLevelY, content.right, seaLevelY, seaLevelPaint);
        labelPaint.textSize = 12 * $fontScale;
        const dayStart = getComputeStartTime().valueOf();
        tides.forEach((tide) => {
            const isHigh = tide.type === 'high';
            const timeText = (isHigh ? '▲ ' : '▼ ') + formatTime(tide.time, undefined, timezone);
            const heightText = formatHeight(tide.height, 10) + (tide.coef != null ? ` (${tide.coef})` : '');
            const pointX = chart.getTransformer(AxisDependency.LEFT).getPixelForValues(tideX(tide, dayStart), 0).x;
            const halfWidth = Math.max(labelPaint.measureText(timeText), labelPaint.measureText(heightText)) / 2;
            // a tide at the start or the end of the day keeps its labels in the chart: against its edge
            const { align, x: labelX } = labelPlacement(pointX, halfWidth, content.left, content.right);
            labelPaint.setTextAlign(align === 'left' ? Align.LEFT : align === 'right' ? Align.RIGHT : Align.CENTER);
            labelPaint.color = isHigh ? HIGH_COLOR : LOW_COLOR;
            canvas.drawText(timeText, labelX, content.bottom + 18 * $fontScale, labelPaint);
            labelPaint.color = colorOnSurface;
            canvas.drawText(heightText, labelX, content.bottom + 34 * $fontScale, labelPaint);
            labelPaint.setTextAlign(Align.CENTER);
        });
    }
</script>

<BaseChart
    {customRenderer}
    height={200}
    {highlightCard}
    highlightFilter={isCurve}
    highlightPerDrag={true}
    onDrawn={drawSeaLevel}
    panGestureOptions={{
        minDist: 50,
        failOffsetYStart: -40,
        failOffsetYEnd: 40
    }}
    styleAxes={false}
    timeGrid={false}
    {timezone}
    bind:chartView
    {...rest} />
