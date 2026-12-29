import { describe, expect, it } from 'vitest';
import { QUERY_API_VERSION, QueryError, aqiPart, buildEnvelope, readWeatherQuery } from './queryRequest';
import type { IntentExtras } from './queryRequest';

function intent(values: Record<string, string | number | boolean>): IntentExtras {
    return {
        hasExtra: (name) => name in values,
        getStringExtra: (name) => (typeof values[name] === 'string' ? (values[name] as string) : null),
        getBooleanExtra: (name, fallback) => (typeof values[name] === 'boolean' ? (values[name] as boolean) : fallback),
        getFloatExtra: (name, fallback) => (typeof values[name] === 'number' ? (values[name] as number) : fallback),
        getIntExtra: (name, fallback) => (typeof values[name] === 'number' ? (values[name] as number) : fallback)
    };
}
const code = (fn: () => unknown) => {
    try {
        fn();
    } catch (error) {
        return error instanceof QueryError ? error.code : 'other';
    }
    return 'none';
};

describe('readWeatherQuery', () => {
    it('reads a plain request as it always was: a place, an id and the asking package', () => {
        expect(readWeatherQuery(intent({ id: 'abc', lat: 45.19, lon: 5.72, package: 'org.tarn.companion' }))).toMatchObject({
            id: 'abc',
            receivingPackage: 'org.tarn.companion',
            place: { lat: expect.closeTo(45.19, 4), lon: expect.closeTo(5.72, 4) },
            include: [],
            forceModel: false,
            ignoreCache: false,
            maxAgeMs: 0
        });
    });

    it('reads the extended extras and no place as "my own place"', () => {
        const query = readWeatherQuery(intent({ id: 'x', package: 'org.tarn.companion', provider: 'meteofrance', model: 'arome', force_model: true, aqi_provider: 'atmo', marine_provider: 'openmeteo', include: 'aqi, marine,aqi', name: ' Grenoble ', timezone: 'Europe/Paris', ignore_cache: true, max_age: 600 }));
        expect(query).toMatchObject({ place: null, provider: 'meteofrance', model: 'arome', forceModel: true, aqiProvider: 'atmo', marineProvider: 'openmeteo', include: ['aqi', 'marine'], name: 'Grenoble', timezone: 'Europe/Paris', ignoreCache: true, maxAgeMs: 600_000 });
    });

    it('refuses a half place, a place that is not on Earth and a value that is not an id', () => {
        expect(code(() => readWeatherQuery(intent({ lat: 45 })))).toBe('unsupported_location');
        expect(code(() => readWeatherQuery(intent({ lat: 91, lon: 5 })))).toBe('unsupported_location');
        expect(code(() => readWeatherQuery(intent({ lat: Number.NaN, lon: 5 })))).toBe('unsupported_location');
        expect(code(() => readWeatherQuery(intent({ lat: 45, lon: 181 })))).toBe('unsupported_location');
        expect(code(() => readWeatherQuery(intent({ provider: 'a b' })))).toBe('unsupported_request');
        expect(code(() => readWeatherQuery(intent({ model: 'x'.repeat(65) })))).toBe('unsupported_request');
        expect(code(() => readWeatherQuery(intent({ include: 'aqi,gps' })))).toBe('unsupported_request');
    });

    it('drops what it can ignore: a bad name or zone, a package that is not one, a huge max age', () => {
        const query = readWeatherQuery(intent({ id: 'x'.repeat(500), package: 'not a package', name: 'a\u0000b', timezone: '../x', max_age: 1e9 }));
        expect(query).toMatchObject({ id: null, receivingPackage: null, maxAgeMs: 6 * 3600 * 1000 });
        expect(query.name).toBeUndefined();
        expect(query.timezone).toBeUndefined();
        expect(readWeatherQuery(intent({ name: 'N'.repeat(500) })).name).toBeUndefined();
    });
});

describe('buildEnvelope', () => {
    it('carries what was used, the zone in seconds and the tides sorted, flat, in metres', () => {
        const envelope = buildEnvelope({
            provider: 'openmeteo',
            model: 'best_match',
            marineProvider: 'openmeteo',
            location: { name: 'Brest', lat: 48.39, lon: -4.49, timezone: 'Europe/Paris', timezoneOffsetHours: 1 },
            attribution: { name: 'Open-Meteo', url: 'https://open-meteo.com', license: 'CC BY 4.0' },
            aqi: { provider: 'openmeteo', scale: 'oss', hourly: [{ time: 1000, value: 12 }] },
            tides: [
                { time: 2000, height: -1.5, type: 'low', coef: 80 },
                { time: 1000, height: 6.1, type: 'high' },
                { time: Number.NaN, height: 1, type: 'high' },
                { time: 3000, height: 1, type: 'mid' as never }
            ]
        });
        expect(envelope).toMatchObject({ schema: 1, apiVersion: QUERY_API_VERSION, provider: 'openmeteo', model: 'best_match', location: { timezone: 'Europe/Paris', timezoneOffset: 3600 } });
        expect(envelope.aqi).toEqual({ provider: 'openmeteo', scale: 'oss', hourly: [{ time: 1000, value: 12 }] });
        expect(envelope.tides).toEqual([
            { time: 1000, height: 6.1, type: 'high' },
            { time: 2000, height: -1.5, type: 'low', coef: 80 }
        ]);
    });

    it('keeps one tide per time (the window and its day may both carry it)', () => {
        const tide = { time: 1000, height: 2, type: 'high' as const };
        expect(buildEnvelope({ provider: 'openmeteo', location: { lat: 1, lon: 2 }, tides: [tide, { ...tide }] }).tides).toEqual([tide]);
    });

    it('leaves out the tides when the marine part was not asked and keeps [] when the point has none', () => {
        const base = { provider: 'openmeteo', location: { lat: 1, lon: 2 } };
        expect('tides' in buildEnvelope(base)).toBe(false);
        expect(buildEnvelope({ ...base, tides: [] }).tides).toEqual([]);
    });
});

describe('aqiPart', () => {
    const pm = { pm2_5: { value: 8.5, unit: 'μg/m³' }, co: { value: 0.2, unit: 'mg/m³' }, o3: { value: Number.NaN, unit: 'μg/m³' }, no2: { value: 3 } };

    it('gives the values of the items as they are, with the scale of the provider and the current pollutants with their own unit', () => {
        const part = aqiPart('openmeteo', 'oss', { currently: { time: 5000, aqi: 21, pollutants: pm }, hourly: [{ time: 4000, aqi: 20 }, { time: 6000, aqi: 30 }, { time: 7000 }, { time: 8000, aqi: Number.NaN }] }, 5500);
        expect(part).toEqual({
            provider: 'openmeteo',
            scale: 'oss',
            current: { time: 5000, value: 21 },
            hourly: [
                { time: 4000, value: 20 },
                { time: 6000, value: 30 }
            ],
            pollutants: { pm2_5: { value: 8.5, unit: 'μg/m³' }, co: { value: 0.2, unit: 'mg/m³' } }
        });
    });

    it('falls back to the last hour that is not after now when the provider has no current item', () => {
        const hourly = [
            { time: 1000, aqi: 10, pollutants: { pm10: { value: 4, unit: 'μg/m³' } } },
            { time: 2000, aqi: 15, pollutants: { pm10: { value: 6, unit: 'μg/m³' } } },
            { time: 3000, aqi: 18 }
        ];
        expect(aqiPart('atmo', 'oss', { currently: { time: 2500 }, hourly }, 2600)).toMatchObject({ current: { time: 2000, value: 15 }, pollutants: { pm10: { value: 6, unit: 'μg/m³' } } });
    });

    it('is absent when the data has no index at all, and has no pollutants key when there are none', () => {
        expect(aqiPart('atmo', 'oss', { currently: { time: 1 }, hourly: [{ time: 2 }] }, 10)).toBeUndefined();
        expect('pollutants' in aqiPart('atmo', 'oss', { hourly: [{ time: 2, aqi: 3 }] }, 1)!).toBe(false);
    });
});
