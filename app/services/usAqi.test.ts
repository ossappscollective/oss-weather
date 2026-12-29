import { describe, expect, it } from 'vitest';
import { pollutantsOfItem, usAqiFromPollutants, usAqiOfItem } from './usAqi';

describe('usAqi', () => {
    it('maps the PM2.5 breakpoints of the EPA table', () => {
        expect(usAqiFromPollutants({ pm25: 9 })?.aqi).toBe(50);
        expect(usAqiFromPollutants({ pm25: 35.4 })?.aqi).toBe(100);
        expect(usAqiFromPollutants({ pm25: 0 })?.aqi).toBe(0);
    });

    it('takes the largest sub-index and names its pollutant', () => {
        expect(usAqiFromPollutants({ pm25: 9, pm10: 154 })).toMatchObject({ dominant: 'pm10' });
    });

    it('ignores hostile numbers and gives nothing without a usable value', () => {
        expect(usAqiFromPollutants({ pm25: Number.NaN, pm10: -3, o3: Number.POSITIVE_INFINITY })).toBeUndefined();
        expect(usAqiFromPollutants(undefined)).toBeUndefined();
    });

    it('reads the pollutants of an item, mass units only', () => {
        expect(pollutantsOfItem({ pm2_5: { unit: 'µg/m³', value: 12 }, co: { unit: 'mg/m3', value: 1 }, o3: { unit: 'ppb', value: 40 } })).toEqual({ pm25: 12, co: 1000 });
        expect(usAqiOfItem({ pollutants: { pm2_5: { unit: 'ug/m3', value: 9 } } })).toBe(50);
        expect(usAqiOfItem({})).toBeUndefined();
    });
});
