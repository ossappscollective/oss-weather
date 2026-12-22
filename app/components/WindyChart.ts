import { Paint, Path, Style } from '@nativescript-community/ui-canvas';
import type { Hourly } from '~/services/providers/weather';
import { WeatherProps } from '~/services/weatherData';
import { nightColor } from '~/variables';

export const ICON_ROW_SCALE = 2;

// Derived row height from container height and number of rows
// Each data row = 1 unit, iconId row = 2 units, plus 1 unit for hour row
export function getRowUnits(dataToShow: WeatherProps[]): number {
    return 1 + dataToShow.reduce((total, prop) => total + (prop === WeatherProps.iconId ? ICON_ROW_SCALE : 1), 0);
}

export function computeWindyViewMinHeight(dataToShow: WeatherProps[], fontScale: number) {
    const rowCount = getRowUnits(dataToShow);
    return rowCount * 22 * fontScale;
}

export interface WindyItemData extends Hourly {
    index: number;
    min: number;
    max: number;
    tempDelta: number;
    curveTempPoints: number[];
    curvePrecipPoints: number[];
    prevWindSpeed?: number;
    nextWindSpeed?: number;
    prevWindGust?: number;
    nextWindGust?: number;
    prevAqi?: number;
    nextAqi?: number;
    maxPrecip: number;
}

export const nightBackColor = nightColor.setAlpha(15).hex;
// modern: neutral night shading and softer data bands, like the hourly chart
export const MODERN_NIGHT_ALPHA = 12;
export const MODERN_BAND_ALPHA = 110;

// shared by every cell of the list
export const textPaint = new Paint();
export const bgPaint = new Paint();
export const fillPaint = new Paint();
fillPaint.setStyle(Style.FILL);
export const pathPaint = new Paint();
pathPaint.setStyle(Style.FILL);
export const curvePath = new Path();
