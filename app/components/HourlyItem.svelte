<script lang="ts">
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { Align, type CanvasView, LayoutAlignment, StaticLayout, Style } from '@nativescript-community/ui-canvas';
    import { showError } from '@shared/utils/showError';
    import WeatherIcon from '~/components/WeatherIcon.svelte';
    import { formatDate, formatTime, getEndOfDay, getLocalTime, lc } from '~/helpers/locale';
    import { getEInkShader } from '~/helpers/einkShader';
    import { getCanvas } from '~/helpers/sveltehelpers';
    import { isEInk } from '~/helpers/theme';
    import type { Hourly } from '~/services/providers/weather';
    import { WeatherProps, formatWeatherValue, showHourlyPopover, weatherDataService } from '~/services/weatherData';
    import { accentFontWeight, alwaysShowPrecipProb, colors, designStyle, fontScale, rainColor, snowColor } from '~/variables';
    import { modernDataColor, precipKind, precipitationFill, splitTimePeriod, textFontFamily, windSpeedColor } from '~/utils/design/designStyle';
    import { splitValueUnit } from '~/utils/weather/valueUnit';
    import { curvePath, getOddColor, getTemperatureGradient, paint, pathPaint, textPaint, whitePaint } from './HourlyItemStyle';

    const MODERN_BAR_INSET = 3;
    const MODERN_BAR_RADIUS = 4;
    const MODERN_GUST_COLOR = '#E24B4A';

    interface Props {
        item: Hourly & {
            index: number;
            min: number;
            max: number;
            tempDelta: number;
            curveTempPoints: number[];
            odd: boolean;
        };
        animated?: boolean;
    }
    const { item, animated = false }: Props = $props();
    const { colorOnSurface, colorOnSurfaceVariant } = $derived($colors);
    $effect.pre(() => {
        textPaint.setFontFamily(textFontFamily($designStyle));
    });
    let canvasView = $state.raw<NativeViewElementNode<CanvasView>>();

    const precipitationHeight = $derived(
        item.precipShowSnow ? (item.snowfall > 1 ? Math.sqrt(item.snowfall) : item.snowfall) : item.precipAccumulation > 1 ? Math.sqrt(item.precipAccumulation) : item.precipAccumulation
    );
    $effect(() => {
        void item;
        void $designStyle;
        void $accentFontWeight;
        canvasView?.nativeView.invalidate();
    });
    const weatherIconSize = 40;

    function drawEInkText(canvas, text, posX, posY) {
        canvas.save();
        const staticLayout = new StaticLayout(text, textPaint, canvas.getWidth(), LayoutAlignment.ALIGN_NORMAL, 1, 0, true);
        const width = staticLayout.getLineWidth(0);
        const height = staticLayout.getHeight();
        canvas.translate(posX, posY - height);
        canvas.drawRoundRect(-width / 2 - 2, -1, width / 2 + 4, height - 0, 4, 4, whitePaint);
        staticLayout.draw(canvas);
        canvas.restore();
    }
    function drawOnCanvas(event) {
        try {
            const endDay = getEndOfDay(undefined, item.timezone).valueOf();
            const canvas = getCanvas(event.canvas); // simple trick to get typings
            const canvasWidth = canvas.getWidth();
            const w2 = canvasWidth / 2;
            const canvasHeight = canvas.getHeight();
            const bottomInset = isEInk ? 0 : 10;
            textPaint.setFontWeight('normal');
            const modern = $designStyle === 'modern' && !isEInk;
            // modern bars: inset and rounded, down near the bottom edge (no color band below)
            const drawBar = (left: number, top: number, right: number) => {
                if (modern) {
                    const radius = Math.min(MODERN_BAR_RADIUS * $fontScale, (canvasHeight - MODERN_BAR_INSET - top) / 2);
                    canvas.drawRoundRect(left + MODERN_BAR_INSET, top, right - MODERN_BAR_INSET, canvasHeight - MODERN_BAR_INSET, radius, radius, paint);
                } else {
                    canvas.drawRect(left, top, right, canvasHeight - bottomInset, paint);
                }
            };

            if (!isEInk && !modern && item.odd && getOddColor()) {
                canvas.drawColor(getOddColor());
            }
            let color;
            const precipProbability = item.precipProbability;
            if ((precipProbability === -1 || precipProbability > 0) && precipitationHeight > 0) {
                const rain = item.rain;
                const snowfall = item.snowfall;
                if (item.mixedRainSnow && rain >= 0.1 && snowfall >= 0.1) {
                    let height = item.rain > 1 ? Math.sqrt(item.rain) : item.rain;
                    let precipTop = (0.5 + (1 - height / 5) / 2) * (canvasHeight - bottomInset);
                    const rainFill = precipitationFill($designStyle, 'rain', rainColor.hex, precipProbability);
                    paint.setColor(rainFill.color);
                    paint.setAlpha(rainFill.alpha);
                    if (isEInk) {
                        paint.setShader(getEInkShader());
                        canvas.drawRect(0, precipTop, canvasWidth / 2, canvasHeight - bottomInset, paint);
                        paint.setShader(null);
                        paint.setStyle(Style.STROKE);
                    }
                    drawBar(0, precipTop, canvasWidth / 2);

                    height = item.snowfall > 1 ? Math.sqrt(item.snowfall) : item.snowfall;
                    precipTop = (0.5 + (1 - height / 5) / 2) * (canvasHeight - bottomInset);
                    const snowFill = precipitationFill($designStyle, 'snow', snowColor.hex, precipProbability);
                    paint.setColor(snowFill.color);
                    paint.setAlpha(snowFill.alpha);
                    if (isEInk) {
                        paint.setShader(getEInkShader());
                        canvas.drawRect(canvasWidth / 2, precipTop, canvasWidth, canvasHeight - bottomInset, paint);
                        paint.setShader(null);
                        paint.setStyle(Style.STROKE);
                    }
                    drawBar(canvasWidth / 2, precipTop, canvasWidth);
                } else {
                    const precipTop = (0.5 + (1 - precipitationHeight / 5) / 2) * (canvasHeight - bottomInset);
                    const precipFill = precipitationFill($designStyle, precipKind(item), item.precipColor, precipProbability);
                    paint.setColor(precipFill.color);
                    paint.setAlpha(precipFill.alpha);
                    if (isEInk) {
                        paint.setShader(getEInkShader());
                        canvas.drawRect(0, precipTop, canvasWidth, canvasHeight - bottomInset, paint);
                        paint.setShader(null);
                        paint.setStyle(Style.STROKE);
                    }
                    drawBar(0, precipTop, canvasWidth);
                }

                if (isEInk) {
                    paint.setStyle(Style.FILL);
                }
            }
            if (($alwaysShowPrecipProb && (precipProbability > 0 || item.precipAccumulation >= 0.1)) || ((precipProbability === -1 || precipProbability > 10) && item.precipAccumulation >= 0.1)) {
                let deltaY = bottomInset + 2;
                textPaint.setTextSize(10 * $fontScale);
                textPaint.setColor(colorOnSurface);
                textPaint.setAlpha(150);
                if (modern) {
                    // amount without unit (the bar says it is precipitation), probability above it
                    deltaY = 4;
                    textPaint.setTextSize(11 * $fontScale);
                    textPaint.setAlpha(255);
                }

                if (item.precipAccumulation >= 0.1) {
                    if (isEInk) {
                        drawEInkText(canvas, formatWeatherValue(item, WeatherProps.precipAccumulation), w2, canvasHeight);
                    } else if (modern) {
                        textPaint.setFontWeight($accentFontWeight);
                        canvas.drawText(splitValueUnit(formatWeatherValue(item, WeatherProps.precipAccumulation)).amount, w2, canvasHeight - deltaY * $fontScale - 2, textPaint);
                        textPaint.setFontWeight('normal');
                    } else {
                        canvas.drawText(formatWeatherValue(item, WeatherProps.precipAccumulation), w2, canvasHeight - deltaY * $fontScale, textPaint);
                    }
                    deltaY += modern ? 13 : 10;
                }
                if (precipProbability > 0) {
                    if (modern) {
                        textPaint.setColor(colorOnSurfaceVariant);
                    }
                    if (isEInk) {
                        drawEInkText(canvas, formatWeatherValue(item, WeatherProps.precipProbability), w2, canvasHeight - deltaY * $fontScale);
                    } else {
                        canvas.drawText(formatWeatherValue(item, WeatherProps.precipProbability), w2, canvasHeight - deltaY * $fontScale, textPaint);
                    }
                }
            }
            canvas.save();
            const iconDecale = 27 * $fontScale + weatherIconSize * $fontScale + 11 * $fontScale;
            const lineOffset = iconDecale + 11 * $fontScale + 13 * $fontScale + (11 * $fontScale + 4);
            const pHeight = canvasHeight - lineOffset - (22 * $fontScale + 10 * $fontScale);

            canvas.translate(0, lineOffset);
            if (item.curveTempPoints) {
                if (!isEInk) {
                    pathPaint.setShader(getTemperatureGradient(item.min, item.max, pHeight + 33));
                }
                const points: number[] = item.curveTempPoints.slice();
                if (item.index === 0) {
                    points.unshift(points[0], points[0], points[0]);
                } else if (item.index === 1) {
                    points.unshift(points[0], points[0]);
                } else if (item.index === 2) {
                    points.unshift(points[0]);
                } else if (points.length === 5) {
                    points.push(points[points.length - 1]);
                } else if (points.length === 4) {
                    points.push(points[points.length - 1], points[points.length - 1]);
                } else if (points.length === 3) {
                    points.push(points[points.length - 1], points[points.length - 1], points[points.length - 1]);
                }
                curvePath.reset();
                const pWidth = canvasWidth;
                const startX = (-5 * canvasWidth) / 2;
                let lastPoint;
                const intensity = 0.2;
                points.forEach((point, pointIndex) => {
                    const curXVal = startX + pWidth * pointIndex;
                    const prevXVal = startX + pWidth * Math.max(pointIndex - 1, 0);
                    const nextXVal = startX + pWidth * Math.min(pointIndex + 1, points.length - 1);
                    const prevPrevXVal = startX + pWidth * Math.max(pointIndex - 2, 0);
                    if (pointIndex === 0) {
                        curvePath.moveTo(startX, pHeight * (1 - point));
                    } else {
                        const prevDx = (curXVal - prevPrevXVal) * intensity;
                        const prevDy = (pHeight * (1 - point) - pHeight * (1 - points[Math.max(pointIndex - 2, 0)])) * intensity;
                        const curDx = (nextXVal - prevXVal) * intensity;
                        const curDy = (pHeight * (1 - points[Math.min(pointIndex + 1, points.length - 1)]) - pHeight * (1 - lastPoint)) * intensity;

                        curvePath.cubicTo(prevXVal + prevDx, pHeight * (1 - lastPoint) + prevDy, curXVal - curDx, pHeight * (1 - point) - curDy, curXVal, pHeight * (1 - point));
                    }
                    lastPoint = point;
                });
                canvas.drawPath(curvePath, pathPaint);
            }
            textPaint.setColor(modern ? colorOnSurface : colorOnSurfaceVariant);
            textPaint.setTextSize((modern ? 15 : 13) * $fontScale);
            // modern: the temperature is the main value of the hour
            textPaint.setFontWeight(modern ? $accentFontWeight : 'normal');
            canvas.drawText(`${formatWeatherValue(item, WeatherProps.temperature)}`, w2, pHeight * (1 - item.tempDelta) - 6 * $fontScale, textPaint);
            textPaint.setFontWeight('normal');
            canvas.restore();

            if (item.cloudCeiling > 0) {
                const heightProb = 1 - item.cloudCeiling / 6000;
                const top = 0.3 * (canvasHeight - 30) * heightProb + 13;
                paint.setColor(item.cloudColor);
                paint.setAlpha((item.cloudCover / 100) * heightProb * 150);
                canvas.drawRect(0, 0, canvasWidth, top, paint);
                textPaint.setColor(color);
                textPaint.setTextSize(10 * $fontScale);
                textPaint.setAlpha((item.cloudCover / 100) * heightProb * 255);
                canvas.drawText(formatWeatherValue(item, WeatherProps.cloudCeiling), w2, top + 20 * $fontScale, textPaint);
                textPaint.setAlpha(255);
                paint.setAlpha(255);
            }
            // if (item.iso > 0) {
            //     const heightProb = 1 - item.iso / 8000;
            //     const top = 0.8 * (canvasHeight - 30) * heightProb + 13;
            //     paint.setAlpha(128);
            //     paint.setColor(snowColor);
            //     paint.setStrokeWidth(2);
            //     canvas.drawLine(0, top, 5, top, paint);
            //     textPaint.setColor(snowColor);
            //     textPaint.setAlpha(128);
            //     textPaint.setTextSize(10 * $fontScale);
            //     textPaint.setTextAlign(Align.LEFT);
            //     canvas.drawText(formatValueToUnit(item.iso, UNITS.Distance), 10, top + 2 * $fontScale, textPaint);
            //     textPaint.setTextAlign(Align.CENTER);
            //     textPaint.setAlpha(255);
            //     paint.setAlpha(255);
            // }
            if (!isEInk && item.aqi && item.aqiColor) {
                paint.setColor(item.aqiColor);
                canvas.drawRect(0, 0, canvasWidth, 3, paint);
                // paint.setColor(item.color);
                // canvas.drawRect(0, canvasHeight - 5, canvasWidth, canvasHeight, paint);
                // } else {
            }
            paint.setColor(item.color);
            if (!isEInk && !modern) {
                canvas.drawRect(0, canvasHeight - bottomInset, canvasWidth, canvasHeight, paint);
            }

            // modern: "now" stands out, the other hours are muted
            const isNow = modern && item.index === 0;
            textPaint.setFontWeight(!modern || isNow ? 'bold' : 'normal');
            textPaint.setColor(!modern || isNow ? colorOnSurface : colorOnSurfaceVariant);
            textPaint.setTextSize(13 * $fontScale);
            if (modern) {
                // the AM/PM marker is drawn smaller; the day is shown by the strip's day chip and a midnight line
                const { period, time } = isNow ? { time: lc('now'), period: '' } : splitTimePeriod(formatTime(item.time, undefined, item.timezone));
                textPaint.setTextAlign(Align.LEFT);
                const timeWidth = textPaint.measureText(time);
                const periodText = period ? ' ' + period : '';
                textPaint.setTextSize(9 * $fontScale);
                const periodWidth = textPaint.measureText(periodText);
                const timeLeft = w2 - (timeWidth + periodWidth) / 2;
                textPaint.setTextSize(13 * $fontScale);
                canvas.drawText(time, timeLeft, 16 * $fontScale, textPaint);
                textPaint.setTextSize(9 * $fontScale);
                canvas.drawText(periodText, timeLeft + timeWidth, 16 * $fontScale, textPaint);
                textPaint.setTextAlign(Align.CENTER);
                if (getLocalTime(item.time, item.timezone).hour() === 0) {
                    paint.setColor(colorOnSurfaceVariant);
                    paint.setAlpha(80);
                    canvas.drawLine(0, 0, 0, canvasHeight, paint);
                }
            } else {
                canvas.drawText(formatTime(item.time, undefined, item.timezone), w2, 16 * $fontScale, textPaint);
                if (item.time > endDay) {
                    textPaint.setTextSize(12 * $fontScale);
                    canvas.drawText(formatDate(item.time, 'ddd', item.timezone), w2, 28 * $fontScale, textPaint);
                }
            }
            textPaint.setFontWeight('normal');

            const windSpeedData = weatherDataService.getItemData(WeatherProps.windSpeed, item);

            let iconDeltaY = 0;
            if (windSpeedData) {
                // the icon font may not have text glyphs: icon and text get their own paint, centered together
                const iconPaint = windSpeedData.paint;
                // modern: the value alone, the unit is implied by the wind icon
                const text = modern ? ` ${windSpeedData.value}` : ` ${windSpeedData.value} ${windSpeedData.subvalue}`;
                iconPaint.setTextSize(11 * $fontScale);
                iconPaint.setColor(modern ? windSpeedColor(item.windSpeed, modernDataColor(WeatherProps.windSpeed) ?? colorOnSurface) : windSpeedData.color || colorOnSurface);
                iconPaint.setTextAlign(Align.LEFT);
                textPaint.setTextSize(11 * $fontScale);
                textPaint.setColor(modern ? colorOnSurfaceVariant : windSpeedData.color || colorOnSurface);
                textPaint.setTextAlign(Align.LEFT);
                const iconWidth = iconPaint.measureText(windSpeedData.icon);
                const left = w2 - (iconWidth + textPaint.measureText(text)) / 2;
                canvas.drawText(windSpeedData.icon, left, iconDecale, iconPaint);
                canvas.drawText(text, left + iconWidth, iconDecale, textPaint);
                textPaint.setTextAlign(Align.CENTER);
            }
            iconDeltaY += 18;
            const windGustData = weatherDataService.getItemData(WeatherProps.windGust, item);
            if (windGustData) {
                // modern: a plain red value unless the gust is a warning (which keeps its filled badge)
                const gustData = modern ? { ...windGustData, subvalue: '', customDrawColor: windGustData.backgroundColor ? windGustData.customDrawColor : MODERN_GUST_COLOR } : windGustData;
                windGustData.customDraw(canvas, $fontScale, paint, gustData, w2, iconDecale + 4 - 18 + iconDeltaY);
            }
        } catch (error) {
            showError(error);
        }
    }
    async function onTap() {
        try {
            await showHourlyPopover(
                item,
                {},
                {
                    anchor: canvasView?.nativeView
                }
            );
        } catch (error) {
            showError(error);
        }
    }
</script>

<canvasview bind:this={canvasView} ondraw={drawOnCanvas} ontap={onTap}>
    <WeatherIcon {animated} iconData={[item.iconId, item.isDay]} isUserInteractionEnabled={false} marginTop={27 * $fontScale} size={weatherIconSize * $fontScale} verticalAlignment="top" />
</canvasview>
