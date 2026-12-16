<script lang="ts">
    import { Color } from '@akylas/nativescript';
    import { textAttributedString } from '~/utils/ui/attributedString';
    import { Align, Canvas, CanvasView, Cap, DashPathEffect, LayoutAlignment, Paint, StaticLayout, Style } from '@nativescript-community/ui-canvas';
    import { closePopover } from '@nativescript-community/ui-popover/svelte5';
    import { formatTime } from '~/helpers/locale';
    import { iconService } from '~/services/icon';
    import type { CommonWeatherData } from '~/services/providers/weather';
    import { CommonData, WeatherProps } from '~/services/weatherData';
    import { hourlyCardData } from '~/utils/charts/hourlyCard';
    import { accentFontWeight, colors, designStyle, fontScale } from '~/variables';
    import { dataTextStyle, modernDataColor, modernLineStyle, precipitationFill, textFontFamily } from '~/utils/design/designStyle';
    import { tempColor } from '~/utils/utils.common';
    import { splitValueUnit } from '~/utils/weather/valueUnit';
    import WeatherIcon from './WeatherIcon.svelte';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { WeatherDataType } from '~/helpers/formatter';

    const labelPaint = new Paint();
    const legendPaint = new Paint();
    legendPaint.setStrokeCap(Cap.ROUND);
    const PRECIPITATION_KEYS: string[] = [WeatherProps.precipAccumulation, WeatherProps.rainPrecipitation, WeatherProps.snowfall];
    const modernTextPaint = new Paint();
    let canvas = $state.raw<NativeViewElementNode<CanvasView>>();

    interface Props {
        item: CommonWeatherData;
        isUserInteractionEnabled?: boolean;
        // opened from the chart: data drawn in the chart get a legend mark in their chart style
        legendKeys?: string[];
        [key: string]: any;
    }
    const { item, isUserInteractionEnabled = true, legendKeys = [], ...rest }: Props = $props();
    const { colorBackground, colorOnSurface, colorOnSurfaceVariant, colorOutline } = $derived($colors);
    const modernStyle = $derived($designStyle === 'modern');
    $effect.pre(() => {
        const fontFamily = textFontFamily($designStyle);
        labelPaint.setFontFamily(fontFamily);
        modernTextPaint.setFontFamily(fontFamily);
    });
    const rowHeight = $derived((modernStyle ? 24 : 19) * $fontScale);
    const data: CommonData[] = $derived(item ? hourlyCardData(item, legendKeys) : undefined);
    const height = $derived((data?.length ?? 0) * rowHeight);
    const animated = iconService.animated;

    $effect(() => {
        void data;
        canvas?.nativeView?.invalidate();
    });

    function drawLegendMark(canvas: Canvas, key: string, top: number) {
        const markTop = top + 5 * $fontScale;
        const markBottom = top + rowHeight - 5 * $fontScale;
        const markX = 3 * $fontScale;
        if (PRECIPITATION_KEYS.indexOf(key) !== -1 && PRECIPITATION_KEYS.some((precipitationKey) => legendKeys.indexOf(precipitationKey) !== -1)) {
            const fill = precipitationFill('modern', key === WeatherProps.snowfall ? 'snow' : 'rain', '#378ADD', 100);
            legendPaint.setStyle(Style.FILL);
            legendPaint.setColor(fill.color);
            legendPaint.setAlpha(fill.alpha);
            canvas.drawRoundRect(markX - 2 * $fontScale, markTop, markX + 2 * $fontScale, markBottom, 2 * $fontScale, 2 * $fontScale, legendPaint);
            return;
        }
        if (legendKeys.indexOf(key) === -1) {
            return;
        }
        const lineStyle = key === WeatherProps.temperature ? { width: 2.5 } : modernLineStyle(key);
        legendPaint.setStyle(Style.STROKE);
        legendPaint.setStrokeWidth(lineStyle.width);
        legendPaint.setPathEffect(lineStyle.dash ? new DashPathEffect(lineStyle.dash, 0) : null);
        legendPaint.setColor(key === WeatherProps.temperature ? tempColor(item.temperature, -20, 30) : (modernDataColor(key) ?? colorOnSurface));
        canvas.drawLine(markX, markTop, markX, markBottom, legendPaint);
    }

    function onDraw({ canvas }: { canvas: Canvas }) {
        const canvasWidth = canvas.getWidth();
        let dy = 0;

        for (let index = 0; index < data.length; index++) {
            const row = data[index];
            const textStyle = dataTextStyle($designStyle, row, { onSurface: colorOnSurface, onSurfaceVariant: colorOnSurfaceVariant }, $fontScale);
            const paint = row.paint || labelPaint;
            paint.color = textStyle.iconColor;
            paint.setTextAlign(Align.CENTER);
            if (modernStyle) {
                // (legend mark), icon, unit right after it, value right aligned
                const centerY = dy + rowHeight / 2;
                const hasLegend = legendKeys.length > 0;
                const iconX = (hasLegend ? 20 : 12) * $fontScale;
                if (hasLegend) {
                    drawLegendMark(canvas, row.key, dy);
                }
                paint.textSize = row.iconFontSize;
                canvas.drawText(row.icon || ' ', iconX, centerY + row.iconFontSize * 0.35, paint);
                const { amount, extra, unit } = row.value !== undefined ? splitValueUnit(row.value, row.subvalue) : { amount: '', unit: '', extra: row.subvalue };
                modernTextPaint.setColor(textStyle.subvalueColor);
                modernTextPaint.setTextSize(textStyle.subvalueFontSize);
                modernTextPaint.setTextAlign(Align.LEFT);
                canvas.drawText(unit, iconX + 16 * $fontScale, centerY + textStyle.subvalueFontSize * 0.35, modernTextPaint);
                modernTextPaint.setTextAlign(Align.RIGHT);
                modernTextPaint.setColor(textStyle.valueColor);
                modernTextPaint.setTextSize(textStyle.valueFontSize);
                modernTextPaint.setFontWeight($accentFontWeight);
                canvas.drawText(amount, canvasWidth, centerY + textStyle.valueFontSize * 0.35, modernTextPaint);
                const amountWidth = modernTextPaint.measureText(amount);
                modernTextPaint.setFontWeight('normal');
                if (extra) {
                    modernTextPaint.setColor(textStyle.subvalueColor);
                    modernTextPaint.setTextSize(textStyle.subvalueFontSize);
                    canvas.drawText(extra, canvasWidth - amountWidth - 6 * $fontScale, centerY + textStyle.valueFontSize * 0.35, modernTextPaint);
                }
                dy += rowHeight;
                continue;
            }
            paint.textSize = row.iconFontSize * 0.8;
            canvas.drawText(row.icon || ' ', 10, dy + rowHeight - (__IOS__ ? 5 : 2) * $fontScale, paint);

            const nativeText = textAttributedString({
                spans: [
                    row.value !== undefined
                        ? {
                              fontSize: 14 * $fontScale,
                              //   verticalAlignment: 'center',
                              color: textStyle.valueColor,
                              text: row.value + (row.subvalue ? ' ' : '\n')
                          }
                        : undefined,
                    row.subvalue !== undefined
                        ? {
                              fontSize: 11 * $fontScale,
                              color: textStyle.subvalueColor,
                              //   verticalAlignment: 'center',
                              text: row.subvalue + '\n'
                          }
                        : undefined
                ].filter((span) => !!span)
            });
            canvas.save();
            const staticLayout = new StaticLayout(nativeText, labelPaint, canvasWidth - 60 * $fontScale, LayoutAlignment.ALIGN_NORMAL, 1, 0, true);
            canvas.translate(30 * $fontScale, dy);
            // const staticLayout = new StaticLayout(dataNString, textPaint, lineWidth, columnIndex === 0 ? LayoutAlignment.ALIGN_OPPOSITE : LayoutAlignment.ALIGN_NORMAL, 1, 0, true);
            // canvas.translate(columnIndex === 0 ? w2 - lineWidth - 5 : w2 + 5, y + lineHeight / 2 - staticLayout.getHeight() / 2);
            staticLayout.draw(canvas);
            canvas.restore();

            dy += rowHeight;
        }
    }
</script>

<!-- popovers are separate root views: the ns-modern class brings the modern css (font, modernPopover) -->
<gesturerootview class={modernStyle ? 'ns-modern' : ''} columns="auto" rows="auto" {...rest}>
    {#if modernStyle}
        <gridlayout
            class="modernPopover"
            borderWidth={__IOS__ ? 0 : 1}
            columns={`${100 * $fontScale},${50 * $fontScale}`}
            {isUserInteractionEnabled}
            rows={`auto,auto,${height}`}
            ontap={() => closePopover()}>
            <WeatherIcon {animated} col={1} iconData={[item.iconId, item.isDay]} {isUserInteractionEnabled} verticalAlignment="top" />
            <label class="modernTitle modernStrong" colSpan={2} text={formatTime(item.time, 'LT', item.timezone)} />
            <label class="modernSubtitle" colSpan={2} marginBottom={8} row={1} text={formatTime(item.time, 'ddd D', item.timezone) + ' · ' + item.description} textWrap={true} />
            <canvasView bind:this={canvas} colSpan={2} row={2} ondraw={onDraw} />
        </gridlayout>
    {:else}
        <gridlayout
            backgroundColor={new Color(colorBackground).setAlpha(240).hex}
            borderColor={colorOutline}
            borderRadius={__IOS__ ? 14 : 8}
            borderWidth={1}
            columns={`${100 * $fontScale},${50 * $fontScale}`}
            {isUserInteractionEnabled}
            padding={5}
            rows={`auto,auto,${height}`}
            ontap={() => closePopover()}>
            <WeatherIcon {animated} col={1} iconData={[item.iconId, item.isDay]} {isUserInteractionEnabled} verticalAlignment="top" />
            <label colSpan={2} fontSize={14 * $fontScale} fontWeight="bold" text={formatTime(item.time, 'LT', item.timezone) + '\n' + formatTime(item.time, 'DD/MM', item.timezone)} />
            <label colSpan={2} fontSize={14 * $fontScale} marginBottom={10} row={1} text={item.description} />
            <!-- <label lineHeight={18 * $fontScale} row={1} text={iconsNativeString} textAlignment="center" verticalTextAlignment="center" /> -->
            <!-- <label col={1} lineHeight={18 * $fontScale} row={1} text={textNativeString} /> -->
            <canvasView bind:this={canvas} colSpan={2} row={2} ondraw={onDraw} />
        </gridlayout>
    {/if}
</gesturerootview>
