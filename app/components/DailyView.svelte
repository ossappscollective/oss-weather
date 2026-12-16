<script module lang="ts">
    import { textAttributedString } from '~/utils/ui/attributedString';
    import { Align, Canvas, LayoutAlignment, Paint, StaticLayout } from '@nativescript-community/ui-canvas';
    import { tempColor } from '~/utils/utils.common';
    import WeatherIcon from '~/components/WeatherIcon.svelte';
    import { formatDate } from '~/helpers/locale';
    import type { DailyData } from '~/services/providers/weather';
    import { CommonData, formatWeatherValue, weatherDataService, WeatherProps } from '~/services/weatherData';
    import { accentFontWeight, colors, dailyDataAlignment, dailyDateFormat, dataIntensity, designStyle, fontScale, showEmptyData, weatherDataLayout, windowSize } from '~/variables';
    import { isDarkTheme, isEInk } from '~/helpers/theme';
    import { cardBackgroundAlpha, dataTextStyle, headerTextStyle, textFontFamily } from '~/utils/design/designStyle';
    import { drawChips, prepareChips } from '~/helpers/chips';
    import { chipsAlignment } from '~/utils/design/chipsLayout';
    import { rangeBarSpan } from '~/utils/design/dataGrid';
    import { DAILY_GRID_OPTIONS, drawCenteredValue, drawGrid, prepareGrid } from '~/helpers/dataGrid';

    // classic daily row: the header (day, date, temperatures) takes the top, small icons the bottom left
    const CHIPS_UNDER_HEADER_TOP = 40;
    const CHIPS_UNDER_HEADER_BOTTOM = 26;
    const MIN_ROW_HEIGHT = 100;

    function classicDataRow(blockHeight: number, fontScale: number) {
        const rowHeight = Math.max(MIN_ROW_HEIGHT * fontScale, blockHeight + (CHIPS_UNDER_HEADER_TOP + CHIPS_UNDER_HEADER_BOTTOM) * fontScale);
        return { rowHeight, blockTop: Math.max(CHIPS_UNDER_HEADER_TOP * fontScale, (rowHeight - blockHeight) / 2) };
    }

    // icon, value and subvalue of the default layout, drawn from the block top
    const CLASSIC_DEFAULT_BLOCK_HEIGHT = 50;

    let textPaint: Paint;
    let textIconPaint: Paint;
    let textIconSubPaint: Paint;
    let paint: Paint;

    const PADDING_LEFT = 7;
    const ICON_WIDTH = 55;
    const DATA_LEFT = 60;

    // modern layout: header (icon | day + condition | low, range bar, high), data below it
    const MODERN_PADDING = 16;
    const MODERN_HEADER_HEIGHT = 56;
    const MODERN_ICON_SIZE = 44;
    const MODERN_ICON_GAP = 10;
    const MODERN_HIGH_TRACK = 34;
    const MODERN_LOW_TRACK = 30;
    const MODERN_TRACK_GAP = 6;
    const MODERN_BAR_WIDTH = 44;
    const MODERN_BAR_HEIGHT = 5;
    const MODERN_CARD_PADDING = 10;
    const MODERN_CARD_RADIUS = 12;
    // blocks layout: drawn up into the header bottom space, with a bottom padding like chips and grid
    const MODERN_BLOCK_LIFT = 6;
    // the wind beaufort is drawn by the data itself, its width is only known once drawn
    const CUSTOM_ICON_WIDTH = 24;
    const MODERN_BLOCK_HEIGHT = 58;
</script>

<script lang="ts">
    // `fullDate`: daily page header, full day name and date
    const { item, animated = false, fullDate = false, ontap }: { item: DailyData; animated?: boolean; fullDate?: boolean; ontap?: (event) => void } = $props();
    const { colorOnSurface, colorOnSurfaceVariant, colorOutline, colorOutlineVariant } = $derived($colors);
    const chipsTheme = $derived({ onSurface: colorOnSurface, onSurfaceVariant: colorOnSurfaceVariant });
    let canvasView;

    if (!textPaint) {
        textPaint = new Paint();
        textIconPaint = new Paint();
        textIconPaint.setTextAlign(Align.CENTER);
        textIconSubPaint = new Paint();
        textIconSubPaint.setTextAlign(Align.CENTER);
        paint = new Paint();
    }

    function redraw() {
        canvasView && canvasView.nativeView.invalidate();
    }

    $effect(() => {
        if (item && $designStyle && $accentFontWeight) {
            redraw();
        }
    });
    $effect(() => {
        if ($dataIntensity !== undefined) {
            redraw();
        }
    });

    const header = $derived(headerTextStyle($designStyle, $fontScale, $accentFontWeight));
    // before the first draw, like the `$:` it replaces
    $effect.pre(() => {
        const fontFamily = textFontFamily($designStyle);
        textPaint.setFontFamily(fontFamily);
        textIconSubPaint.setFontFamily(fontFamily);
    });
    const modern = $derived($designStyle === 'modern');
    // modern: only the grid sits in a card, chips already have their own background
    const cardPadding = $derived(modern && $weatherDataLayout === 'grid' ? MODERN_CARD_PADDING * $fontScale : 0);
    const chipsLeft = $derived(modern ? MODERN_PADDING + cardPadding : DATA_LEFT * $fontScale);
    const blockWidth = $derived(modern ? $windowSize.width - 2 * (MODERN_PADDING + cardPadding) : $windowSize.width - chipsLeft - ICON_WIDTH * $fontScale - 16);
    const chipsAlign = $derived(chipsAlignment($dailyDataAlignment));

    const iconsData = $derived(weatherDataService.getIconsData({ item, filter: [WeatherProps.windBeaufort], type: 'daily' }));
    // chips and grid wrap, so the row height depends on them and must be known before drawing
    // with "show missing values", grid and chips keep a placeholder for data with no value
    const blockItems = $derived($showEmptyData ? weatherDataService.getIconsSlots({ item, filter: [WeatherProps.windBeaufort], type: 'daily' }) : iconsData);
    const chips = $derived($weatherDataLayout === 'chips' ? prepareChips(blockItems, blockWidth, $designStyle, chipsTheme, $fontScale, chipsAlign) : null);
    const grid = $derived($weatherDataLayout === 'grid' ? prepareGrid(blockItems, blockWidth, DAILY_GRID_OPTIONS, $designStyle, chipsTheme, $fontScale) : null);
    const blockHeight = $derived(chips?.height ?? grid?.height);
    const modernDataHeight = $derived(blockHeight !== undefined ? blockHeight + 2 * cardPadding + 12 * $fontScale : iconsData.length ? MODERN_BLOCK_HEIGHT * $fontScale : 4 * $fontScale);
    const classicBlockHeight = $derived(blockHeight ?? (iconsData.length ? CLASSIC_DEFAULT_BLOCK_HEIGHT * $fontScale : undefined));
    const classicRow = $derived(classicBlockHeight !== undefined ? classicDataRow(classicBlockHeight, $fontScale) : undefined);
    const rowHeight = $derived(modern ? MODERN_HEADER_HEIGHT * $fontScale + modernDataHeight : (classicRow?.rowHeight ?? 100 * $fontScale));

    function ellipsize(text: string, maxWidth: number) {
        if (textPaint.measureText(text) <= maxWidth) {
            return text;
        }
        let shortened = text;
        while (shortened.length > 1 && textPaint.measureText(shortened + '…') > maxWidth) {
            shortened = shortened.slice(0, -1);
        }
        return shortened + '…';
    }

    // how many of the small icons, drawn in a row from `start`, end before `limit`
    function iconsFitting(widths: number[], start: number, limit: number) {
        let right = start;
        let count = 0;
        for (const width of widths) {
            right += width;
            if (right > limit) {
                break;
            }
            count++;
        }
        return count;
    }

    function drawModernHeader(canvas: Canvas, canvasWidth: number) {
        // the weather icon (native view) is at the left: same place on every row for a quick glance
        const left = MODERN_PADDING + (MODERN_ICON_SIZE + MODERN_ICON_GAP) * $fontScale;
        const right = canvasWidth - MODERN_PADDING;
        const centerY = (MODERN_HEADER_HEIGHT * $fontScale) / 2;
        // the right group: high, range bar, low
        const barRight = right - (MODERN_HIGH_TRACK + MODERN_TRACK_GAP) * $fontScale;
        const barLeft = barRight - MODERN_BAR_WIDTH * $fontScale;
        const temperaturesLeft = barLeft - (MODERN_TRACK_GAP + MODERN_LOW_TRACK + 8) * $fontScale;

        textPaint.setTextAlign(Align.LEFT);
        textPaint.setTextSize(header.daySize);
        textPaint.setFontWeight(header.dayWeight);
        textPaint.setColor(colorOnSurface);
        const dayText = formatDate(item.time, fullDate ? 'dddd' : 'ddd', item.timezone);
        const baseline = centerY - 2 * $fontScale;
        canvas.drawText(dayText, left, baseline, textPaint);
        const dateLeft = left + textPaint.measureText(dayText) + 5 * $fontScale;
        textPaint.setFontWeight('normal');
        textPaint.setTextSize(header.dateSize);
        textPaint.setColor(colorOnSurfaceVariant);
        const dateText = formatDate(item.time, fullDate ? 'D MMMM' : dailyDateFormat, item.timezone);
        canvas.drawText(dateText, dateLeft, baseline, textPaint);

        // small icons (and beaufort) after the widest day and date, so they line up on every row, or after the description
        // when the date leaves no room for them
        const widest = (texts: string[]) => Math.max(...texts.map((text) => textPaint.measureText(text)));
        // a numeric date has the same format every day, only its digits change: a month name does
        const dateWidth = widest(
            fullDate
                ? Array.from({ length: 12 }, (_, month) => formatDate(Date.UTC(2026, month, 28), 'D MMMM', item.timezone))
                : [formatDate(item.time, dailyDateFormat, item.timezone).replace(/\d/g, '8')]
        );
        textPaint.setTextSize(header.daySize);
        textPaint.setFontWeight(header.dayWeight);
        const dayWidth = widest(Array.from({ length: 7 }, (_, index) => formatDate(item.time + index * 24 * 3600 * 1000, fullDate ? 'dddd' : 'ddd', item.timezone)));
        const iconsLeft = left + dayWidth + 5 * $fontScale + dateWidth + 10 * $fontScale;
        const windBeaufortData = weatherDataService.getItemData(WeatherProps.windBeaufort, item);
        const smallItems = weatherDataService.getSmallIconsData({ item, type: 'daily' }).concat(windBeaufortData ? [windBeaufortData] : []);
        const iconWidth = (data: CommonData) => {
            if (data.customDraw) {
                return CUSTOM_ICON_WIDTH * $fontScale;
            }
            const iconPaint = data.paint || textIconPaint;
            iconPaint.setTextSize(data.iconFontSize * 0.8);
            return data.icon ? iconPaint.measureText(data.icon) + 6 * $fontScale : 0;
        };
        const drawSmallIcons = (items: CommonData[], start: number, baseline: number) => {
            let iconLeft = start;
            for (const data of items) {
                const iconPaint = data.paint || textIconPaint;
                iconPaint.setTextAlign(Align.LEFT);
                iconPaint.setTextSize(data.iconFontSize * 0.8);
                iconPaint.setColor(data.color || colorOnSurfaceVariant);
                if (data.customDraw) {
                    iconLeft += data.customDraw(canvas, $fontScale, iconPaint, data, iconLeft, baseline - 13 * $fontScale, false);
                } else if (data.icon) {
                    canvas.drawText(data.icon, iconLeft, baseline, iconPaint);
                    iconLeft += iconPaint.measureText(data.icon) + 6 * $fontScale;
                }
            }
        };
        const iconWidths = smallItems.map(iconWidth);
        const iconsAfterDate = iconsFitting(iconWidths, iconsLeft, temperaturesLeft) === iconWidths.length;
        if (iconsAfterDate) {
            drawSmallIcons(smallItems, iconsLeft, baseline);
        }

        // right group: high, range bar, low
        textPaint.setTextAlign(Align.RIGHT);
        textPaint.setTextSize(header.maxTempSize);
        textPaint.setFontWeight(header.maxTempWeight);
        textPaint.setColor(colorOnSurface);
        canvas.drawText(formatWeatherValue(item, WeatherProps.temperatureMax), right, centerY + header.maxTempSize * 0.35, textPaint);
        textPaint.setFontWeight('normal');
        // the bar shows where the day's low-high sits within the lowest/highest of the shown days
        const barHalfHeight = (MODERN_BAR_HEIGHT * $fontScale) / 2;
        paint.setColor(colorOnSurface);
        paint.setAlpha(25);
        canvas.drawRoundRect(barLeft, centerY - barHalfHeight, barRight, centerY + barHalfHeight, barHalfHeight, barHalfHeight, paint);
        if (Number.isFinite(item.weekTemperatureMin) && Number.isFinite(item.weekTemperatureMax)) {
            const { end, start } = rangeBarSpan(item.temperatureMin, item.temperatureMax, item.weekTemperatureMin, item.weekTemperatureMax);
            const spanLeft = barLeft + start * (barRight - barLeft);
            const spanRight = Math.max(spanLeft + 2 * barHalfHeight, barLeft + end * (barRight - barLeft));
            // the high temperature color (same scale as the hourly chart line): how warm the day gets
            paint.setColor(tempColor(item.temperatureMax, -20, 30));
            canvas.drawRoundRect(spanLeft, centerY - barHalfHeight, spanRight, centerY + barHalfHeight, barHalfHeight, barHalfHeight, paint);
        }
        textPaint.setTextSize(header.minTempSize);
        textPaint.setColor(colorOnSurfaceVariant);
        canvas.drawText(formatWeatherValue(item, WeatherProps.temperatureMin), barLeft - MODERN_TRACK_GAP * $fontScale, centerY + header.minTempSize * 0.35, textPaint);

        // condition under the day, up to the temperatures (and the icons when they did not fit after the date)
        const descriptionBaseline = centerY + 16 * $fontScale;
        const room = temperaturesLeft - left;
        const iconsWidth = iconWidths.reduce((sum, width) => sum + width, 0);
        textPaint.setTextAlign(Align.LEFT);
        textPaint.setTextSize(13 * $fontScale);
        const description = ellipsize(item.description ?? '', iconsAfterDate ? room : Math.max(room / 2, room - iconsWidth - 10 * $fontScale));
        canvas.drawText(description, left, descriptionBaseline, textPaint);
        if (!iconsAfterDate) {
            const start = left + textPaint.measureText(description) + 10 * $fontScale;
            drawSmallIcons(smallItems.slice(0, iconsFitting(iconWidths, start, temperaturesLeft)), start, descriptionBaseline);
        }
    }
    function drawOnCanvas({ canvas }: { canvas: Canvas }) {
        const canvasWidth = canvas.getWidth();
        const canvasHeight = canvas.getHeight();
        if (modern) {
            paint.setColor(colorOutlineVariant);
            canvas.drawLine(0, canvasHeight - 1, canvasWidth, canvasHeight - 1, paint);
            drawModernHeader(canvas, canvasWidth);
            const headerHeight = MODERN_HEADER_HEIGHT * $fontScale;
            canvas.save();
            canvas.translate(0, headerHeight);
            if (cardPadding > 0) {
                // the grid sits in a light card, like in the top view
                if (!isEInk) {
                    const radius = MODERN_CARD_RADIUS * $fontScale;
                    paint.setColor(colorOnSurface);
                    paint.setAlpha(cardBackgroundAlpha(isDarkTheme()));
                    canvas.drawRoundRect(MODERN_PADDING, 0, canvasWidth - MODERN_PADDING, blockHeight + 2 * cardPadding, radius, radius, paint);
                }
                drawData(canvas, canvasWidth, canvasHeight - headerHeight, MODERN_PADDING, canvasWidth - MODERN_PADDING, cardPadding);
            } else {
                drawData(canvas, canvasWidth, canvasHeight - headerHeight, MODERN_PADDING, canvasWidth - MODERN_PADDING, 0);
            }
            canvas.restore();
            return;
        }
        paint.setColor(item.color);
        if (!isEInk) {
            canvas.drawRect(canvasWidth - 5, 0, canvasWidth, canvasHeight, paint);
        }
        paint.setColor(colorOutline);
        canvas.drawLine(0, canvasHeight, canvasWidth, canvasHeight - 1, paint);

        textPaint.setTextAlign(Align.RIGHT);
        textPaint.setTextSize(13 * $fontScale);
        textPaint.setColor(colorOnSurfaceVariant);
        canvas.drawText(item.description, canvasWidth - 10, canvasHeight - 15, textPaint);
        textPaint.setTextAlign(Align.LEFT);
        // textPaint.setTextSize(header.daySize);
        // textPaint.setFontWeight(header.dayWeight);
        // textPaint.setColor(colorOnSurface);
        // const dayText = formatDate(item.time, 'ddd', item.timezone);
        // canvas.drawText(dayText, PADDING_LEFT, dayBaseline, textPaint);
        // const dateLeft = header.dateInline ? PADDING_LEFT + textPaint.measureText(dayText) + 6 * $fontScale : PADDING_LEFT;
        // textPaint.setFontWeight(200);
        // textPaint.setColor(colorOnSurfaceVariant);
        // textPaint.setTextSize(header.dateSize);
        // canvas.drawText(formatDate(item.time, dailyDateFormat, item.timezone), dateLeft, header.dateInline ? dayBaseline : 46 * $fontScale, textPaint);

        let nString = textAttributedString({
            spans: [
                {
                    fontSize: header.daySize,
                    fontWeight: header.dayWeight,
                    color: colorOnSurface,
                    text: formatDate(item.time, 'ddd', item.timezone)
                },
                {
                    fontSize: header.dateSize,
                    fontWeight: 400,
                    color: colorOnSurfaceVariant,
                    text: ' ' + formatDate(item.time, dailyDateFormat, item.timezone)
                }
            ]
        });
        canvas.save();
        const dayBaseline = (header.dateInline ? 26 : 26) * $fontScale;
        let staticLayout = new StaticLayout(nString, textPaint, canvasWidth - 10, LayoutAlignment.ALIGN_NORMAL, 1, 0, true);
        canvas.translate(PADDING_LEFT, 8);
        staticLayout.draw(canvas);
        canvas.restore();

        textPaint.setColor(colorOnSurface);

        nString = textAttributedString({
            spans: [
                {
                    fontSize: header.minTempSize,
                    fontWeight: 400,
                    color: colorOnSurfaceVariant,
                    text: formatWeatherValue(item, WeatherProps.temperatureMin)
                },
                {
                    fontSize: header.maxTempSize,
                    fontWeight: header.maxTempWeight,
                    color: colorOnSurface,
                    text: '' + formatWeatherValue(item, WeatherProps.temperatureMax)
                }
            ]
        });
        canvas.save();
        staticLayout = new StaticLayout(nString, textPaint, canvasWidth - 10, LayoutAlignment.ALIGN_OPPOSITE, 1, 0, true);
        canvas.translate(0, 10);
        staticLayout.draw(canvas);
        canvas.restore();

        const windBeaufortData = weatherDataService.getItemData(WeatherProps.windBeaufort, item);
        if (windBeaufortData) {
            windBeaufortData.paint.setColor(windBeaufortData.color || colorOnSurface);
            windBeaufortData.paint.setTextSize(windBeaufortData.iconFontSize);
            canvas.drawText(item.windBeaufortIcon, 50, canvasHeight - 1.4 * windBeaufortData.iconFontSize, windBeaufortData.paint);
        }

        // const moonData = weatherDataService.getItemData(WeatherProps.moon, item);
        // if (moonData) {
        //     moonData.paint.setColor(moonData.color);
        //     moonData.paint.setTextSize(moonData.iconFontSize);
        //     canvas.drawText(moonData.icon, 18, canvasHeight - 1.4 * moonData.iconFontSize, moonData.paint);
        // }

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

        drawData(canvas, canvasWidth, canvasHeight, blockHeight !== undefined ? chipsLeft : DATA_LEFT * $fontScale, canvasWidth - ICON_WIDTH * $fontScale - 10, classicRow?.blockTop ?? canvasHeight / 2);
    }

    function drawData(canvas: Canvas, canvasWidth: number, canvasHeight: number, clipLeft: number, clipRight: number, blockTop: number) {
        const centeredItemsToDraw = iconsData;
        const count = centeredItemsToDraw.length;
        paint.setColor(colorOutline);
        // modern blocks are lifted a bit above the data area
        canvas.clipRect(clipLeft, modern ? -MODERN_BLOCK_LIFT * $fontScale : 0, clipRight, canvasHeight);
        switch ($weatherDataLayout) {
            case 'chips':
                if (chips) {
                    drawChips(canvas, chips, chipsLeft, blockTop, $designStyle, chipsTheme, $fontScale);
                }
                break;
            case 'grid':
                if (grid) {
                    drawGrid(canvas, grid, chipsLeft, blockTop, $designStyle, chipsTheme, $fontScale);
                }
                break;
            default:
            case 'default': {
                // modern: right under the header instead of centered
                const iconsTop = modern ? -MODERN_BLOCK_LIFT * $fontScale : blockTop;
                for (let index = 0; index < centeredItemsToDraw.length; index++) {
                    const entry = centeredItemsToDraw[index];

                    const entryX =
                        $dailyDataAlignment === 'left'
                            ? 80 * $fontScale + index * 45 * $fontScale
                            : $dailyDataAlignment === 'right'
                              ? canvasWidth - 100 * $fontScale - (count - 1 - index) * 45 * $fontScale
                              : canvasWidth / 2 - 20 / $fontScale - ((count - 1) / 2 - index) * 45 * $fontScale;
                    const textStyle = dataTextStyle($designStyle, entry, { onSurface: colorOnSurface, onSurfaceVariant: colorOnSurfaceVariant }, $fontScale);
                    const paint = entry.paint || textIconPaint;
                    paint.setTextAlign(Align.CENTER);
                    // if (entry.customDraw) {
                    //     entry.customDraw(canvas, $fontScale, paint, entry, entryX, iconsTop + 20, 40);
                    // } else {
                    paint.setTextSize(entry.iconFontSize);
                    paint.setColor(textStyle.iconColor);
                    if (entry.icon) {
                        canvas.drawText(entry.icon, entryX, iconsTop + 20, paint);
                    }
                    if (entry.value) {
                        textIconSubPaint.setTextSize(textStyle.valueFontSize);
                        textIconSubPaint.setColor(textStyle.valueColor);
                        const valueY = iconsTop + 20 + 19 * $fontScale;
                        if (modern) {
                            drawCenteredValue(canvas, textIconSubPaint, entry.value, entryX, valueY, $fontScale);
                        } else {
                            canvas.drawText(entry.value + '', entryX, valueY, textIconSubPaint);
                        }
                    }
                    if (entry.subvalue) {
                        textIconSubPaint.setTextSize(textStyle.subvalueFontSize);
                        textIconSubPaint.setColor(textStyle.subvalueColor);
                        canvas.drawText(entry.subvalue + '', entryX, iconsTop + 20 + 30 * $fontScale, textIconSubPaint);
                    }
                    // }
                }
                break;
            }
        }
    }
</script>

<canvasview bind:this={canvasView} height={rowHeight} ondraw={drawOnCanvas} {ontap}>
    {#if modern}
        <WeatherIcon
            {animated}
            horizontalAlignment="left"
            iconData={[item.iconId, item.isDay]}
            marginLeft={MODERN_PADDING}
            marginTop={((MODERN_HEADER_HEIGHT - MODERN_ICON_SIZE) * $fontScale) / 2}
            size={MODERN_ICON_SIZE * $fontScale}
            verticalAlignment="top" />
    {:else}
        <WeatherIcon {animated} horizontalAlignment="right" iconData={[item.iconId, item.isDay]} marginRight={10} marginTop={7} size={ICON_WIDTH * $fontScale} />
    {/if}
</canvasview>
