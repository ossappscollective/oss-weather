<script lang="ts">
    import { Color, GridLayout } from '@akylas/nativescript';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { textAttributedString } from '~/utils/ui/attributedString';
    import { Align, Canvas, LayoutAlignment, Paint, StaticLayout, Style } from '@nativescript-community/ui-canvas';
    import { CanvasLabel } from '@nativescript-community/ui-canvaslabel/canvaslabel.common';
    import { CombinedChart } from '@nativescript-community/ui-chart';
    import { AxisBase } from '@nativescript-community/ui-chart/components/AxisBase';
    import { XAxisPosition } from '@nativescript-community/ui-chart/components/XAxis';
    import { CombinedData } from '@nativescript-community/ui-chart/data/CombinedData';
    import { LineData } from '@nativescript-community/ui-chart/data/LineData';
    import { LineDataSet } from '@nativescript-community/ui-chart/data/LineDataSet';
    import type { Highlight } from '@nativescript-community/ui-chart/highlight/Highlight';
    import BaseChart from '~/components/common/BaseChart.svelte';
    import type { HighlightCardContent } from '~/utils/charts/chartDraw';
    import { showError } from '@shared/utils/showError';
    import dayjs, { Dayjs } from 'dayjs';
    import { GetTimesResult, getMoonPosition, getPosition, getTimes } from 'suncalc';
    import { getMoonPhase, getMoonPhaseName, moonIcon } from '~/helpers/formatter';
    import { formatTime, getLocalTime, getStartOfDay, l, lc } from '~/helpers/locale';
    import { onThemeChanged } from '~/helpers/theme';
    import { WeatherLocation } from '~/services/api';
    import { pickDate } from '~/utils/utils.common';
    import { accentFontWeight, colors, designStyle, fontScale, fonts, onFontScaleChanged } from '~/variables';
    import { styledDataIcon } from '~/utils/design/designStyle';
    import { formatHoursMinutes } from '~/utils/time/duration';
    import { getMoonIlluminationPercent } from '~/helpers/moon';
    import { get } from 'svelte/store';
    import { modernColors } from '~/helpers/modernTheme';

    const nightPaint = new Paint();
    const nightLiinePaint = new Paint();
    const subCanvasTextPaint = new Paint();

    const PI = Math.PI;
    const PI_DIV2 = PI / 2;
    const TO_DEG = 180 / PI;
    const TO_RAD = PI / 180;
    import { untrack } from 'svelte';
    import { type CompassInfo, getCompassInfo } from './AstronomyCompass';

    interface Props {
        location: WeatherLocation;
        selectableDate?: boolean;
        timezone: string;
        startTime?: Dayjs;
        isCurrentDay?: boolean;
        [key: string]: any;
    }
    // startTime follows the day buttons of the view: it is replaced locally
    let { location, selectableDate = true, timezone, startTime = getLocalTime(undefined, timezone), isCurrentDay = false, ...rest }: Props = $props();
    const { colorOnSurface } = $derived($colors);
    let chartView = $state.raw<NativeViewElementNode<CombinedChart>>();
    let gridLayout: NativeViewElementNode<GridLayout>;
    let bottomLabel: NativeViewElementNode<CanvasLabel>;

    let chartInitialized = false;
    // let limitLine: LimitLine;
    let sunPoses: any[]; // SunPosition[];
    let moonPoses: any[]; // MoonPosition[];

    // $: DEV_LOG && console.log('isCurrentDay changed ', isCurrentDay);

    onFontScaleChanged(redraw);

    // let canvasView;
    function redraw() {
        gridLayout?.nativeView.eachChild((child) => {
            bottomLabel?.nativeView?.redraw();
            if (typeof child['invalidate'] === 'function') {
                child['invalidate']();
            }
            return true;
        });
    }
    $effect(() => {
        void isCurrentDay;
        untrack(redraw);
    });

    // the hour and minute picked on the chart, kept when the day changes
    let selectedClock = $state.raw<{ hour: number; minute: number }>(null);
    const selectedTime = $derived(selectedClock ? startTime.set('h', selectedClock.hour).set('m', selectedClock.minute) : startTime);

    const moonPaint = new Paint();
    moonPaint.strokeWidth = 1.5;

    // modern: light neutral night shading and line, palette sun (amber) and moon (violet) curves
    const MODERN_SUN_COLOR = '#EF9F27';
    const MODERN_MOON_COLOR = '#7F77DD';
    const modern = $derived($designStyle === 'modern');
    function updateTheme() {
        const modernStyle = $designStyle === 'modern';
        // modern: below the horizon is mostly covered by the card color, leaving the sun arc above it
        nightPaint.color = modernStyle ? new Color(get(modernColors).colorModernCard).setAlpha(215) : new Color($colors.colorBackground).setAlpha(170);
        nightLiinePaint.color = new Color($colors.colorOnSurface).setAlpha(modernStyle ? 60 : 150);
    }
    updateTheme();
    onThemeChanged(() => {
        updateTheme();
        const chart = chartView?.nativeView;
        if (chart) {
            const newColor = $colors.colorOnSurface;
            // DEV_LOG && console.log('onThemeChanged', !!chart, colorOnSurface, newColor);
            const leftAxis = chart.leftAxis;
            const xAxis = chart.xAxis;
            leftAxis.textColor = xAxis.textColor = newColor;
            if (modern) {
                xAxis.textColor = $colors.colorOnSurfaceVariant;
            }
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

    function updateChartData() {
        if (!chartView) {
            return;
        }
        const computeStartTime = getStartOfDay(startTime, timezone);
        // DEV_LOG && console.log('updateChartData', startTime, timezone, computeStartTime);
        const chart = chartView.nativeView;
        const sets = [];
        sunPoses = [];
        moonPoses = [];
        for (let index = 0; index <= 24 * 60; index += 10) {
            const date = computeStartTime.add(index, 'minutes').toDate();
            sunPoses.push(getPosition(date, location.coord.lat, location.coord.lon));
            moonPoses.push(getMoonPosition(date, location.coord.lat, location.coord.lon));
        }
        if (!chartInitialized) {
            chartInitialized = true;
            const leftAxis = chart.leftAxis;
            const xAxis = chart.xAxis;

            leftAxis.textColor = xAxis.textColor = colorOnSurface;
            if (modern) {
                xAxis.textColor = $colors.colorOnSurfaceVariant;
                xAxis.textSize = 11 * $fontScale;
            }
            chart.setExtraOffsets(0, 0, 0, 0);
            chart.minOffset = 0;
            chart.clipDataToContent = false;
            leftAxis.labelCount = 0;
            leftAxis.drawGridLines = false;
            leftAxis.drawAxisLine = false;
            leftAxis.drawLabels = false;
            leftAxis.axisMinimum = -PI_DIV2;
            leftAxis.axisMaximum = PI_DIV2;
            xAxis.position = XAxisPosition.BOTTOM_INSIDE;
            xAxis.forcedInterval = 24;
            xAxis.axisMinimum = 0;
            xAxis.axisMaximum = (24 * 60) / 10;
            xAxis.drawAxisLine = false;
            xAxis.drawGridLines = false;
            xAxis.ensureVisible = true;
            xAxis.labelTextAlign = Align.CENTER;
            xAxis.drawLabels = true;
            xAxis.valueFormatter = {
                getAxisLabel(value: any, axis: AxisBase) {
                    const time = computeStartTime.add(value * 10, 'minutes').valueOf();
                    // modern: hours only, like the hourly chart
                    return formatTime(time, modern ? 'HH' : undefined, timezone);
                }
            };
            // if (!limitLine) {
            //     limitLine = new LimitLine(0, 'test');
            //     limitLine.setLineColor('white');
            //     limitLine.enableDashedLine(3, 3, 0);
            //     limitLine.textColor=('white');
            //     limitLine.ensureVisible = true;
            //     xAxis.addLimitLine(limitLine);
            // }
        }
        // const nowMinutes = startTime.diff(computeStartTime, 'minutes');
        // limitLine.setLabel(formatTime(startTime));
        // limitLine.setLimit(nowMinutes / 10);

        const chartData = chart.lineData;
        if (!chartData) {
            let set = new LineDataSet(sunPoses, 'sun', undefined, 'altitude');
            set.fillFormatter = {
                getFillLinePosition: (dataSet, dataProvider) => 0
            };
            set.fillColor = set.color = modern ? MODERN_SUN_COLOR : '#ffdd55';
            set.fillAlpha = modern ? 35 : 50;
            set.drawFilledEnabled = true;
            set.lineWidth = modern ? 2.5 : 3;
            sets.push(set);
            set = new LineDataSet(moonPoses, 'moon', undefined, 'altitude');
            set.color = modern ? MODERN_MOON_COLOR : '#bbb';
            set.lineWidth = modern ? 1.5 : 1;
            if (modern) {
                set.enableDashedLine(4, 4, 0);
            }
            sets.unshift(set);

            const data = new CombinedData();
            data.lineData = new LineData(sets);
            chart.data = data;

            if (startTime && isCurrentDay) {
                const nowMinutes = startTime.diff(getStartOfDay(startTime, timezone), 'minutes');
                // DEV_LOG && console.log('highlight current day', isCurrentDay, startTime, dayjs(startTime), nowMinutes);
                const highlights = chart.getHighlightByXValue(nowMinutes / 10);
                chart.highlight(highlights[0]);
            } else if (!modern) {
                // modern: no time cursor on other days (it would sit at midnight)
                const highlights = chart.getHighlightByXValue(0);
                chart.highlight(highlights[0]);
            }
        } else {
            chartData.getDataSetByIndex(1).values = sunPoses;
            chartData.getDataSetByIndex(1).notifyDataSetChanged();
            chartData.getDataSetByIndex(0).values = moonPoses;
            chartData.getDataSetByIndex(0).notifyDataSetChanged();
            chart.data.notifyDataChanged();
            chart.notifyDataSetChanged();
            chart.invalidate();
        }
    }

    function timeAt(position: number) {
        return startTime.set('h', Math.min(Math.floor(position / 6), 23)).set('m', (position * 10) % 60);
    }
    function onHighlight(highlight: Highlight) {
        if (highlight) {
            const time = timeAt(highlight.x);
            selectedClock = { hour: time.get('h'), minute: time.get('m') };
            bottomLabel?.nativeView?.redraw();
        }
    }
    // below the horizon, over the curves
    function drawNightOverlay(canvas: Canvas) {
        const height = canvas.getHeight();
        canvas.drawRect(0, height / 2, canvas.getWidth(), height, nightPaint);
        canvas.drawLine(0, height / 2, canvas.getWidth(), height / 2, nightLiinePaint);
    }
    // elevation of the sun and the moon at the highlighted time
    function highlightCard(highlights: Highlight[], chart: CombinedChart): HighlightCardContent {
        const rows = highlights.map((highlight) => {
            const set = chart.data.getDataSetByHighlight(highlight);
            return { name: lc(set.label), color: set.color, text: Math.round(highlight.entry['altitude'] * TO_DEG) + '°' };
        });
        // samples keep the card size while the values change
        return { title: formatTime(timeAt(highlights[0].x)), titleSample: formatTime(startTime.set('h', 20).set('m', 8)), valueSample: '-88°', rows };
    }

    async function selectDate() {
        try {
            const date = await pickDate(dayjs(selectedTime));
            if (date && selectedTime.valueOf() !== date) {
                updateStartTime(getLocalTime(date, timezone));
            }
        } catch (error) {
            showError(error);
        }
    }

    $effect(() => {
        if (chartView) {
            void startTime;
            void location;
            try {
                untrack(updateChartData);
            } catch (err) {
                showError(err);
            }
        }
    });

    function updateStartTime(time: Dayjs) {
        startTime = time;
    }
    const sun = $derived.by(() => {
        try {
            const date = startTime.add(startTime.get('h') === 0 ? 1 : 0, 'h').toDate();
            //   const date = getStartOfDay(startTime, 0).toDate();
            const times: GetTimesResult = getTimes(date, location.coord.lat, location.coord.lon);
            return {
                moonPhase: getMoonPhase(date),
                times,
                sunriseEnd: dayjs.utc(times.sunriseEnd.valueOf()).valueOf(),
                sunsetStart: dayjs.utc(times.sunsetStart.valueOf()).valueOf()
            };
            // DEV_LOG && console.log('sunsetStart', sunsetStart, startTime, date, date.valueOf(), Date.now(), Date.now() - sunsetStart);
            // sunriseEndAzimuth = getCompassInfo(getPosition(sunTimes.sunriseEnd, location.coord.lat, location.coord.lon).azimuth * TO_DEG + 180);
            // sunsetStartAzimuth = getCompassInfo(getPosition(sunTimes.sunsetStart, location.coord.lat, location.coord.lon).azimuth * TO_DEG + 180);
        } catch (err) {
            console.error(err);
            return null;
        }
    });
    const moonPhase = $derived(sun?.moonPhase);
    const sunTimes = $derived(sun?.times);
    const sunriseEnd = $derived(sun?.sunriseEnd);
    const sunsetStart = $derived(sun?.sunsetStart);
    const azimuths = $derived.by(() => {
        try {
            const date = selectedTime.toDate();
            return {
                sun: getCompassInfo(getPosition(date, location.coord.lat, location.coord.lon).azimuth * TO_DEG + 180),
                moon: getCompassInfo(getMoonPosition(date, location.coord.lat, location.coord.lon).azimuth * TO_DEG + 180)
            };
        } catch (err) {
            console.error(err);
            return null;
        }
    });

    // async function setDateTime() {
    //     try {
    //         const SliderPopover = (await import('~/components/SliderPopover.svelte')).default;
    //         const nowMinutes = startTime.diff(startTime.startOf('d'), 'minutes');
    //         showPopover({
    //             view: SliderPopover,
    //             anchor: bottomLabel,
    //             vertPos: VerticalPosition.ABOVE,
    //             props: {
    //                 backgroundColor: new Color($widgetBackgroundColor).setAlpha(200).hex,
    //                 min: 0,
    //                 max: 24 * 60 - 1,
    //                 step: 1,
    //                 value: nowMinutes,
    //                 formatter(value) {
    //                     const hours = Math.floor(value / 60);
    //                     const minutes = value % 60;
    //                     return formatTime(dayjs().set('h', hours).set('m', minutes));
    //                 },
    //                 valueFormatter(value) {
    //                     const hours = Math.floor(value / 60);
    //                     const minutes = value % 60;
    //                     return formatTime(dayjs().set('h', hours).set('m', minutes));
    //                 },
    //                 onChange(value) {
    //                     const hours = Math.floor(value / 60);
    //                     const minutes = value % 60;
    //                     startTime = startTime.set('h', hours).set('m', minutes);
    //                 }
    //             }
    //         });
    //     } catch (err) {
    //         showError(err);
    //     }
    // }

    function drawMoonPosition({ canvas }: { canvas: Canvas }) {
        const canvasWidth = canvas.getWidth();
        const canvasHeight = canvas.getHeight();

        if (!azimuths) {
            return;
        }
        moonPaint.setColor(colorOnSurface);

        const cx = canvasWidth - 60;
        const cy = canvasHeight / 2;
        const cr = 14;

        function getCenter(bearing, altitude?) {
            const rad = TO_RAD * ((bearing - 90) % 360);
            // const ryd = (cr) * (1 - Math.max(0, altitude) / 90);
            const ryd = cr;
            const result = [cx + Math.cos(rad) * ryd, cy + +Math.sin(rad) * ryd];
            return result;
        }
        moonPaint.setColor('darkgray');
        moonPaint.style = Style.STROKE;
        canvas.drawCircle(cx, cy, cr, moonPaint);
        moonPaint.style = Style.FILL;
        moonPaint.setColor('gray');
        let center = getCenter(azimuths.moon.bearing);
        canvas.drawCircle(center[0], center[1], 5, moonPaint);
        moonPaint.setColor('#ffdd55');
        center = getCenter(azimuths.sun.bearing);
        canvas.drawCircle(center[0], center[1], 5, moonPaint);
    }

    function onSubCanvasDraw({ canvas }: { canvas: Canvas }) {
        const canvasWidth = canvas.getWidth();
        const padding = 10;

        subCanvasTextPaint.setTextAlign(Align.LEFT);
        subCanvasTextPaint.textSize = 13 * $fontScale;
        subCanvasTextPaint.color = colorOnSurface;
        function drawOnSubCanvas(spans, paddingTop, leftPadding = padding, alignment = LayoutAlignment.ALIGN_NORMAL) {
            const nString = textAttributedString({
                spans
            });
            const staticLayout = new StaticLayout(nString, subCanvasTextPaint, canvasWidth, alignment, 1, 0, true);
            canvas.translate(leftPadding, 2 * padding + paddingTop);
            staticLayout.draw(canvas);
        }

        // canvas.save();
        // drawOnSubCanvas(
        //     [
        //         {
        //             color: '#ffa500',
        //             fontFamily: $fonts.mdi,
        //             text: 'mdi-weather-sunset-up',
        //             verticalAlignment: 'center'
        //         },
        //         {
        //             text: ' ' + lc('sunrise') + ':',
        //             verticalAlignment: 'center'
        //         }
        //     ],
        //     0
        // );
        // subCanvasTextPaint.setTextAlign(Align.RIGHT);
        // canvas.drawText(formatTime(sunriseEnd, undefined, timezone), w - 2 * padding, 13, subCanvasTextPaint);
        // subCanvasTextPaint.setTextAlign(Align.LEFT);
        // canvas.restore();
        // canvas.save();
        // drawOnSubCanvas(
        //     [
        //         {
        //             color: '#ff7200',
        //             fontFamily: $fonts.mdi,
        //             text: 'mdi-weather-sunset-down',
        //             verticalAlignment: 'center'
        //         },
        //         {
        //             text: ' ' + lc('sunset') + ':',
        //             verticalAlignment: 'center'
        //         }
        //     ],
        //     30
        // );
        // subCanvasTextPaint.setTextAlign(Align.RIGHT);
        // canvas.drawText(formatTime(sunsetStart, undefined, timezone), w - 2 * padding, 13, subCanvasTextPaint);
        // canvas.restore();
        const now = Date.now();
        const rows: [string | object[], string | object[]][] = [
                [
                    [
                        {
                            color: '#ffa500',
                            fontFamily: $fonts.mdi,
                            text: 'mdi-weather-sunset-up',
                            verticalTextAlignment: 'center'
                        },
                        {
                            text: ' ' + lc('sunrise') + ':',
                            verticalTextAlignment: 'center'
                        }
                    ],
                    [
                        {
                            text: formatTime(sunriseEnd, undefined, timezone),
                            verticalTextAlignment: 'center'
                        }
                    ]
                ],
                [
                    [
                        {
                            color: '#ff7200',
                            fontFamily: $fonts.mdi,
                            text: 'mdi-weather-sunset-down',
                            verticalTextAlignment: 'center'
                        },
                        {
                            text: ' ' + lc('sunset') + ':',
                            verticalTextAlignment: 'center'
                        }
                    ],
                    [
                        {
                            text: formatTime(sunsetStart, undefined, timezone),
                            verticalTextAlignment: 'center'
                        }
                    ]
                ],
                [lc('daylight_duration'), dayjs.duration({ milliseconds: sunsetStart - sunriseEnd }).humanize()]
        ];
        if (isCurrentDay && now >= sunriseEnd && now < sunsetStart) {
            rows.push([lc('daylight_left'), dayjs.duration({ milliseconds: sunsetStart - now }).humanize()]);
        }
        rows.push([lc('moon_phase'), getMoonPhaseName(moonPhase)]);
        rows.forEach(([label, value], index) => {
            const rowY = (30 + 30 * index) * $fontScale;
            subCanvasTextPaint.setTextAlign(Align.LEFT);
            if (Array.isArray(label)) {
                canvas.save();
                drawOnSubCanvas(label, rowY - 35 * $fontScale);
                canvas.restore();
            } else {
                canvas.drawText(label + ':', padding, rowY, subCanvasTextPaint);
            }
            if (Array.isArray(value)) {
                canvas.save();
                subCanvasTextPaint.setTextAlign(Align.LEFT);
                drawOnSubCanvas(value, rowY - 35 * $fontScale, -10, LayoutAlignment.ALIGN_OPPOSITE);
                canvas.restore();
            } else {
                subCanvasTextPaint.setTextAlign(Align.RIGHT);
                canvas.drawText(value, canvasWidth - padding, rowY, subCanvasTextPaint);
            }
        });
    }
</script>

<gesturerootview bind:this={gridLayout} columns="*,*" rows={`${selectableDate ? 50 : 0},200,${modern ? 'auto,auto' : '50,250'}`} {...rest}>
    <mdbutton
        class="icon-btn"
        horizontalAlignment="left"
        text="mdi-chevron-left"
        variant="text"
        visibility={selectableDate ? 'visible' : 'hidden'}
        ontap={() => updateStartTime(startTime.subtract(1, 'd'))} />
    <label
        colSpan={2}
        fontSize={17}
        marginLeft={50}
        marginRight={50}
        text={formatTime(startTime, 'LL', timezone)}
        textAlignment="center"
        verticalTextAlignment="center"
        visibility={selectableDate ? 'visible' : 'hidden'}
        ontap={selectDate} />
    <mdbutton
        class="icon-btn"
        col={1}
        horizontalAlignment="right"
        text="mdi-chevron-right"
        variant="text"
        visibility={selectableDate ? 'visible' : 'hidden'}
        ontap={() => updateStartTime(startTime.add(1, 'd'))} />
    <BaseChart colSpan={3} {highlightCard} highlightPerDrag={true} onDrawn={drawNightOverlay} {onHighlight} row={1} styleAxes={false} timeGrid={false} {timezone} bind:chartView />
    {#if sunTimes && modern}
        <!-- sunrise, daylight (and what is left today), sunset and moon on one line, then the moon phase -->
        <gridlayout colSpan={2} columns="auto,*,auto,auto" padding="8 16 4 16" row={2}>
            <label class="modernTitle modernStrong" verticalAlignment="center">
                <cspan color={MODERN_SUN_COLOR} fontFamily={$fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text="mdi-weather-sunset-up" />
                <cspan fontWeight={$accentFontWeight} text={' ' + formatTime(sunriseEnd, undefined, timezone)} />
            </label>
            <stacklayout col={1} verticalAlignment="center">
                <label class="modernSubtitle" text={formatHoursMinutes(sunsetStart - sunriseEnd)} textAlignment="center" />
                <label
                    class="modernSubtitle modernAccent"
                    text={lc('left') + ' ' + formatHoursMinutes(sunsetStart - Date.now())}
                    textAlignment="center"
                    visibility={isCurrentDay && Date.now() >= sunriseEnd && Date.now() < sunsetStart ? 'visible' : 'collapse'} />
            </stacklayout>
            <label class="modernTitle modernStrong" col={2} verticalAlignment="center">
                <cspan color="#D85A30" fontFamily={$fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text="mdi-weather-sunset-down" />
                <cspan fontWeight={$accentFontWeight} text={' ' + formatTime(sunsetStart, undefined, timezone)} />
            </label>
            <label class="modernTitle modernStrong" col={3} marginLeft={14} verticalAlignment="center">
                <cspan
                    color={MODERN_MOON_COLOR}
                    fontFamily={$fonts.wd}
                    fontSize={18 * $fontScale}
                    fontWeight="normal"
                    text={styledDataIcon('modern', { fontFamily: 'wi', icon: moonIcon(moonPhase, location.coord) }).icon} />
                <cspan fontWeight={$accentFontWeight} text={' ' + getMoonIlluminationPercent(startTime.toDate()) + '%'} />
            </label>
        </gridlayout>
        <stacklayout colSpan={2} padding="4 0 10 0" row={3}>
            <gridlayout class="modernKeyValue" columns="*,auto">
                <label class="modernSubtitle" text={lc('moon_phase')} verticalAlignment="center" />
                <label class="modernTitle modernStrong" col={1} text={getMoonPhaseName(moonPhase)} />
            </gridlayout>
        </stacklayout>
    {:else if sunTimes}
        <canvaslabel bind:this={bottomLabel} colSpan={3} padding="0 10 0 10" row={2} ondraw={drawMoonPosition}>
            <cgroup color="#ffa500" fontSize={18 * $fontScale} verticalAlignment="middle">
                <cspan fontFamily={$fonts.mdi} text="mdi-weather-sunset-up" />
                <cspan fontWeight={$accentFontWeight} text={' ' + formatTime(sunriseEnd, undefined, timezone)} />
            </cgroup>
            <cgroup color="#ff7200" fontSize={18 * $fontScale} textAlignment="center" verticalAlignment="middle">
                <cspan fontFamily={$fonts.mdi} text="mdi-weather-sunset-down" />
                <cspan fontWeight={$accentFontWeight} text={' ' + formatTime(sunsetStart, undefined, timezone)} />
            </cgroup>
            <cgroup fontSize={18 * $fontScale} textAlignment="right" verticalAlignment="middle">
                <!-- <cspan text={moonAzimuth.exact + '(' + Math.round(illumination.fraction * 100) + '%) '} /> -->
                <cspan fontFamily={$fonts.wi} text={moonIcon(moonPhase, location.coord)} />
            </cgroup>
        </canvaslabel>
    {/if}
    <canvasview colSpan={2} padding={10} row={3} visibility={modern ? 'collapse' : 'visible'} ondraw={onSubCanvasDraw}>
        <!-- <CompassView row={3} {location} updateWithSensor={false} date={startTime} /> -->
        <!-- <canvaslabel row={3} col={1} fontSize={13} padding={10} height={200}>
        <cgroup paddingTop={10}>
            <cspan fontFamily={$fonts.mdi} text="mdi-weather-sunset-up" color="#ffa500" />
            <cspan text={lc('sunrise')} />
        </cgroup>
        <cspan text={formatTime(sunTimes.sunriseEnd) + ' ' + sunriseEndAzimuth.exact} textAlignment="right" paddingTop={10} />
        <cgroup paddingTop={40}>
            <cspan fontFamily={$fonts.mdi} text="mdi-weather-sunset-down" color="#ff7200" />
            <cspan text={lc('sunset')} />
        </cgroup>
        <cspan text={formatTime(sunTimes.sunsetStart) + ' ' + sunsetStartAzimuth.exact} textAlignment="right" paddingTop={40} />
    </canvaslabel> -->
    </canvasview>
</gesturerootview>
