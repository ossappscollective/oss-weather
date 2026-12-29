import { describe, expect, it } from 'vitest';
import { QUERY_API_VERSION, QueryError, buildEnvelope, readWeatherQuery } from './queryRequest';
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
            aqi: { provider: 'openmeteo', scale: 'eaqi' },
            tides: [
                { time: 2000, height: -1.5, type: 'low', coef: 80 },
                { time: 1000, height: 6.1, type: 'high' },
                { time: Number.NaN, height: 1, type: 'high' },
                { time: 3000, height: 1, type: 'mid' as never }
            ]
        });
        expect(envelope).toMatchObject({ schema: 1, apiVersion: QUERY_API_VERSION, provider: 'openmeteo', model: 'best_match', location: { timezone: 'Europe/Paris', timezoneOffset: 3600 } });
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
