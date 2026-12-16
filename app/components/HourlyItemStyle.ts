import { Align, LinearGradient, Paint, Path, Style } from '@nativescript-community/ui-canvas';
import { ApplicationSettings, Color } from '@nativescript/core';
import { DEFAULT_HOURLY_ODD_COLORS, SETTINGS_HOURLY_ODD_COLORS } from '~/helpers/constants';
import { isEInk, theme } from '~/helpers/theme';
import { prefs } from '~/services/preferences';
import { generateGradient } from '~/utils/utils.common';

// shared by every hour cell of the lists
export const textPaint = new Paint();
textPaint.setTextAlign(Align.CENTER);
export const paint = new Paint();
paint.setTextAlign(Align.CENTER);
export const whitePaint = new Paint();
export const pathPaint = new Paint();
pathPaint.setStrokeWidth(5);
pathPaint.setStyle(Style.STROKE);
export const curvePath = new Path();

if (isEInk) {
    whitePaint.setColor('#ffffff');
    pathPaint.setColor('#7f7f7f');
}

let lastGradient: { min: number; max: number; gradient: LinearGradient };
export function getTemperatureGradient(min: number, max: number, height: number) {
    if (!lastGradient || lastGradient.min !== min || lastGradient.max !== max) {
        lastGradient = generateGradient(5, min, max, height, 0);
    }
    return lastGradient.gradient;
}

function readOddColor() {
    return ApplicationSettings.getBoolean(SETTINGS_HOURLY_ODD_COLORS, DEFAULT_HOURLY_ODD_COLORS) ? new Color((theme === 'black' ? 0.2 : 0.05) * 255, 120, 120, 120) : null;
}
let oddColor = readOddColor();
prefs.on(`key:${SETTINGS_HOURLY_ODD_COLORS}`, () => {
    oddColor = readOddColor();
});
export function getOddColor() {
    return oddColor;
}
