import { loadImageSync } from '@akylas/nativescript-app-utils';
import { LinearGradient, TileMode } from '@nativescript-community/ui-canvas';
import { Application, Color, Device, Frame, ImageSource, Utils } from '@nativescript/core';
import { Dayjs } from 'dayjs';
import { lc } from '~/helpers/locale';

export { restartApp } from '@akylas/nativescript-app-utils';

export const sdkVersion = parseInt(Device.sdkVersion, 10);

export function loadImage(imagePath, options) {
    if (!imagePath) {
        return null;
    }
    if (imagePath.startsWith('android.resource://')) {
        //@ts-expect-error needs widgets plugin typings
        const drawable: android.graphics.drawable.BitmapDrawable = com.akylas.weather.widgets.DrawableUtils.tryLoadExternalDrawable(
            Utils.android.getApplicationContext(),
            android.net.Uri.parse(imagePath)
        );
        return drawable ? new ImageSource(drawable.getBitmap()) : null;
    }
    const image = loadImageSync(imagePath, options);
    // loadImageSync always returns an ImageSource, even when decoding failed. Such an ImageSource is truthy
    // but drawing it (canvas.drawBitmap) crashes the app with a native NPE
    return (__ANDROID__ ? image?.android : image?.ios) ? image : null;
}

declare module '@nativescript/core/ui/frame' {
    interface Frame {
        _getRootFragmentManager(): androidx.fragment.app.FragmentManager;
    }
}
export async function pickDate(currentDate: Dayjs) {
    if (__ANDROID__) {
        return new Promise<number>((resolve, reject) => {
            const datePicker = com.google.android.material.datepicker.MaterialDatePicker.Builder.datePicker()
                .setTitleText(lc('pick_date'))
                .setSelection(new java.lang.Long(currentDate.valueOf()))
                .build();
            datePicker.addOnDismissListener(
                new android.content.DialogInterface.OnDismissListener({
                    onDismiss: () => {
                        resolve(datePicker.getSelection().longValue());
                    }
                })
            );
            const parentView = Frame.topmost() || Application.getRootView();
            datePicker.show(parentView._getRootFragmentManager(), 'datepicker');
        });
    }
}

export function tempColor(temperature, min, max) {
    // Map the temperature to a 0-1 range
    let ratio = (temperature - min) / (max - min);
    ratio = ratio < 0 ? 0 : ratio > 1 ? 1 : ratio;

    // Scrunch the green/cyan range in the middle
    const sign = ratio < 0.5 ? -1 : 1;
    ratio = (sign * Math.pow(2 * Math.abs(ratio - 0.5), 0.35)) / 2 + 0.5;

    // Linear interpolation between the cold and hot
    const h0 = 259;
    const h1 = 12;
    const hue = h0 * (1 - ratio) + h1 * ratio;
    // DEV_LOG && console.log('tempColor', temperature, min, max, hue);
    return new Color(255, hue, 75, 90, 'hsv');
}
export function generateGradient(nbColor, min, max, height, posOffset) {
    const tmin = -20;
    const tmax = 30;
    // const tmin = Math.min(min, -30);
    // const tmax = Math.max(max, 30);
    const colors = [];
    const positions = [];
    const posDelta = 1 / nbColor;
    const tempDelta = (max - min) / nbColor;
    for (let index = 0; index < nbColor; index++) {
        colors.push(tempColor(max - index * tempDelta, tmin, tmax));
        positions.push(posOffset + posDelta * index);
    }

    colors.push(tempColor(min, tmin, tmax));
    positions.push(posOffset + 1);
    // console.log('generateGradient', min, max, height, posOffset, colors, positions);
    return {
        min,
        max,
        height,
        gradient: new LinearGradient(0, 0, 0, height, colors, positions, TileMode.CLAMP)
    };
}

export function nearest(arr: number[], value: number) {
    let low = 0;
    let index = 0;
    while (value > arr[index + 1]) {
        low++;
        index++;
    }
    return [low, low < arr.length - 1 ? low + 1 : low];
}
export function getIndexedColor(value: number, indexes: number[], colors: string[], mix = false) {
    if (isNaN(value)) {
        return null;
    }
    const [low, high] = nearest(indexes, value);

    if (mix) {
        return Color.mix(new Color(colors[low]), new Color(colors[high]), ((value - indexes[low]) / (indexes[high] - indexes[low])) * 100).hex;
    } else {
        return colors[low];
    }
}

// Windy-style wind speed color scale (speed in km/h), starting at 10 km/h
const WIND_SPEED_INDEXES = [15, 21, 33, 40, 50, 70];
const WIND_SPEED_COLORS = ['#73ddfa', '#00e90b', '#dfb800', '#ff9106', '#ff5231', '#ff0294'];

export function windSpeedColor(speedKmh: number): string | null {
    const value = Math.round(speedKmh);
    if (!value || value < 10) {
        return null;
    }
    return getIndexedColor(value, WIND_SPEED_INDEXES, WIND_SPEED_COLORS, true);
}
