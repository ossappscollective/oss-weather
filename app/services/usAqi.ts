// Copyright (c) 2022 Martin Guillon, MIT (see LICENSE). Same code as Tarn's app/core/weather/usAqi.ts, which is the owner's own too.
// The US EPA air quality index (AQI) from pollutant concentrations, for sources that give pollutants but no US index (OSS Weather's own `aqi` is an EEA style scale and must never reach the watch,
// whose bands are the six US EPA ones). Breakpoints: EPA "Technical Assistance Document for the Reporting of Daily Air Quality" (2024 revision, PM2.5 breakpoints of 2024-05). The index is the
// largest sub-index of the pollutants given. Pure, no clock. Simplification: the concentration of the hour is used as it is (EPA averages PM over 24 h with NowCast, O3 and CO over 8 h): the
// result is an approximation of the official hourly index, the same one every weather app computes from model output.

/** Pollutants in micrograms per cubic metre, the unit of Open-Meteo and of OSS Weather's air quality items. Every field is optional. */
export interface Pollutants {
    pm25?: number;
    pm10?: number;
    o3?: number;
    no2?: number;
    so2?: number;
    co?: number;
}

export type PollutantKey = keyof Pollutants;

/** One band: concentration low..high (in the pollutant's EPA unit) maps linearly to index low..high. */
type Band = readonly [concLow: number, concHigh: number, aqiLow: number, aqiHigh: number];

interface Spec {
    bands: readonly Band[];
    /** Digits kept after the point (EPA truncates, it does not round, before the lookup). */
    decimals: number;
    /** Micrograms per cubic metre to the EPA unit; 1 for the particles. */
    perUgm3: number;
}

/** Molar volume of an ideal gas at 25 degrees Celsius and 1 atm, litres per mole (EPA reference conditions). */
const MOLAR_VOLUME = 24.45;
const ppbPerUgm3 = (molarMass: number): number => MOLAR_VOLUME / molarMass;

const SPECS: Readonly<Record<PollutantKey, Spec>> = {
    // ug/m3
    pm25: {
        decimals: 1,
        perUgm3: 1,
        bands: [
            [0, 9, 0, 50],
            [9.1, 35.4, 51, 100],
            [35.5, 55.4, 101, 150],
            [55.5, 125.4, 151, 200],
            [125.5, 225.4, 201, 300],
            [225.5, 325.4, 301, 500],
        ],
    },
    // ug/m3
    pm10: {
        decimals: 0,
        perUgm3: 1,
        bands: [
            [0, 54, 0, 50],
            [55, 154, 51, 100],
            [155, 254, 101, 150],
            [255, 354, 151, 200],
            [355, 424, 201, 300],
            [425, 604, 301, 500],
        ],
    },
    // ppm, 8 hour table (the 1 hour table starts at 0.125 ppm and is not needed: the 8 hour one is at least as high there)
    o3: {
        decimals: 3,
        perUgm3: ppbPerUgm3(48) / 1000,
        bands: [
            [0, 0.054, 0, 50],
            [0.055, 0.07, 51, 100],
            [0.071, 0.085, 101, 150],
            [0.086, 0.105, 151, 200],
            [0.106, 0.2, 201, 300],
        ],
    },
    // ppb, 1 hour
    no2: {
        decimals: 0,
        perUgm3: ppbPerUgm3(46.01),
        bands: [
            [0, 53, 0, 50],
            [54, 100, 51, 100],
            [101, 360, 101, 150],
            [361, 649, 151, 200],
            [650, 1249, 201, 300],
            [1250, 2049, 301, 500],
        ],
    },
    // ppb, 1 hour (EPA moves to the 24 hour table above 304 ppb: the same bands extended, as a one hour value)
    so2: {
        decimals: 0,
        perUgm3: ppbPerUgm3(64.07),
        bands: [
            [0, 35, 0, 50],
            [36, 75, 51, 100],
            [76, 185, 101, 150],
            [186, 304, 151, 200],
            [305, 604, 201, 300],
            [605, 1004, 301, 500],
        ],
    },
    // ppm, 8 hour
    co: {
        decimals: 1,
        perUgm3: ppbPerUgm3(28.01) / 1000,
        bands: [
            [0, 4.4, 0, 50],
            [4.5, 9.4, 51, 100],
            [9.5, 12.4, 101, 150],
            [12.5, 15.4, 151, 200],
            [15.5, 30.4, 201, 300],
            [30.5, 50.4, 301, 500],
        ],
    },
};

const KEYS = Object.keys(SPECS) as PollutantKey[];
export const US_AQI_MAX = 500;

/**
 * The sub-index of one concentration (in micrograms per cubic metre): the EPA unit, truncated, linear inside its band. A concentration under the first band is 0, one over the last band
 * is capped at 500 (the scale ends there). undefined for a value that is not a finite number or is negative.
 */
export function usSubIndex(pollutant: PollutantKey, microgramsPerM3: number | undefined): number | undefined {
    const spec = SPECS[pollutant];
    if (!spec || typeof microgramsPerM3 !== 'number' || !Number.isFinite(microgramsPerM3) || microgramsPerM3 < 0) {
        return undefined;
    }
    const factor = 10 ** spec.decimals;
    const concentration = Math.floor(microgramsPerM3 * spec.perUgm3 * factor + 1e-9) / factor;
    const last = spec.bands[spec.bands.length - 1];
    if (concentration >= last[1]) {
        // ozone has no table above 0.2 ppm in this simplification: it ends at 300
        return Math.min(US_AQI_MAX, last[3]);
    }
    for (const [concLow, concHigh, aqiLow, aqiHigh] of spec.bands) {
        if (concentration <= concHigh) {
            // a value between two bands (the gap of the truncation) belongs to the upper one
            const from = Math.max(concentration, concLow);
            return Math.round(((aqiHigh - aqiLow) / (concHigh - concLow)) * (from - concLow) + aqiLow);
        }
    }
    return undefined;
}

export interface UsAqiResult {
    /** 0 to 500. */
    aqi: number;
    /** The pollutant with the largest sub-index. */
    dominant: PollutantKey;
}

/** The US EPA index of the pollutants given (the largest sub-index), or undefined when none has a usable value. Hostile numbers (NaN, negative, Infinity) are ignored. */
export function usAqiFromPollutants(pollutants: Pollutants | undefined): UsAqiResult | undefined {
    let best: UsAqiResult | undefined;
    for (const key of KEYS) {
        const index = usSubIndex(key, pollutants?.[key]);
        if (index !== undefined && (best === undefined || index > best.aqi)) {
            best = { aqi: index, dominant: key };
        }
    }
    return best;
}

/** The pollutants of an item of the app (`{ pm2_5: { unit, value } }`) in micrograms per cubic metre. Mass units only (ug/m3, mg/m3); another unit is left out, never guessed. */
export function pollutantsOfItem(pollutants: Record<string, { unit?: string; value?: number } | undefined> | undefined): Pollutants {
    const result: Pollutants = {};
    if (!pollutants) {
        return result;
    }
    const keys: [string, PollutantKey][] = [['pm2_5', 'pm25'], ['pm10', 'pm10'], ['o3', 'o3'], ['no2', 'no2'], ['so2', 'so2'], ['co', 'co']];
    for (const [from, to] of keys) {
        const entry = pollutants[from];
        if (!entry || typeof entry.value !== 'number' || !Number.isFinite(entry.value) || typeof entry.unit !== 'string') {
            continue;
        }
        const unit = entry.unit.toLowerCase().replace(/[µμ]/g, 'u').replace(/³/g, '3').replace(/\s/g, '');
        if (unit === 'ug/m3') {
            result[to] = entry.value;
        } else if (unit === 'mg/m3') {
            result[to] = entry.value * 1000;
        }
    }
    return result;
}

/** The US EPA index of an item with pollutants, or undefined. Next to the app's own `aqi` (a European style scale), never instead of it. */
export function usAqiOfItem(item: { pollutants?: Record<string, { unit?: string; value?: number } | undefined> } | undefined): number | undefined {
    return item?.pollutants ? usAqiFromPollutants(pollutantsOfItem(item.pollutants))?.aqi : undefined;
}
