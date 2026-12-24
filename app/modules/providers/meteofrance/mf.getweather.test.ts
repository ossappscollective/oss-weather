import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the provider imports the NativeScript runtime and the app services: they are mocked, the mapping is real
// webpack DefinePlugin globals read when the module loads
vi.hoisted(() => {
    globalThis['MF_DEFAULT_KEY'] = '';
    globalThis['MF_API_KEY'] = 'public-api-key';
    globalThis['__DEV__'] = false;
});
vi.mock('@nativescript/core', () => ({
    knownFolders: { temp: () => ({ path: '/tmp' }) },
    path: { join: (...parts: string[]) => parts.join('/') },
    ApplicationSettings: { getString: () => '', getNumber: (_key: string, fallback: number) => fallback, getBoolean: () => false, remove: () => {}, setString: () => {}, hasKey: () => false }
}));
vi.mock('@nativescript/core/application-settings', () => ({ getString: () => '' }));
vi.mock('~/helpers/constants', () => ({ NB_DAYS_FORECAST: 7, NB_HOURS_FORECAST: 72, NB_MINUTES_FORECAST: 60 }));
vi.mock('~/helpers/formatter', () => ({ WeatherDataType: {}, weatherDataIconColors: (data: unknown) => data }));
vi.mock('~/helpers/locale', async () => {
    const { default: dayjs } = await import('dayjs');
    return {
        lang: 'en',
        lc: (key: string) => key,
        titlecase: (text: string) => text,
        getStartOfDay: (time: number) => dayjs(time).startOf('d'),
        getEndOfDay: (time: number) => dayjs(time).endOf('d')
    };
});
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('~/services/api', () => ({ request }));
vi.mock('~/services/preferences', () => ({ prefs: { on: () => {} } }));
vi.mock('~/services/providers/weatherprovider', () => ({ WeatherProvider: class {} }));
vi.mock('@nativescript-community/https', () => ({ request: vi.fn() }));
vi.mock('@shared/utils/curlify', () => ({}));

import forecast from './fixtures/forecast-outside-france.json';
import { MFProvider } from './mf';

// London: `v2/forecast` is served worldwide, `v3/nowcast/rain` answers 400 "Unknown ID" outside France
const LOCATION = { coord: { lat: 51.5, lon: -0.12 }, name: 'London' };

function mockApi(overrides: { forecast?: () => Promise<unknown>; nowcast?: () => Promise<unknown>; observation?: () => Promise<unknown> } = {}) {
    request.mockImplementation(({ url }: { url: string }) => {
        if (url.includes('v2/forecast')) {
            return (overrides.forecast ?? (() => Promise.resolve({ content: forecast })))();
        }
        if (url.includes('v3/nowcast/rain')) {
            return (overrides.nowcast ?? (() => Promise.reject(new Error('HTTP 400 Unknown ID'))))();
        }
        return (overrides.observation ?? (() => Promise.resolve({ content: {} })))();
    });
}

describe('MFProvider.getWeather outside France', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(forecast.properties.forecast[0].time * 1000);
    });
    afterEach(() => {
        vi.useRealTimers();
        request.mockReset();
    });

    it('returns the forecast when the rain nowcast is refused', async () => {
        mockApi();
        const weather = await new MFProvider().getWeather(LOCATION);
        expect(weather.hourly.length).toBeGreaterThan(0);
        expect(weather.daily.data).toHaveLength(forecast.properties.daily_forecast.length);
        expect(weather.minutely.data).toEqual([]);
    });

    it('returns the forecast when the observation is refused', async () => {
        mockApi({ observation: () => Promise.reject(new Error('HTTP 500')) });
        const weather = await new MFProvider().getWeather(LOCATION);
        expect(weather.hourly.length).toBeGreaterThan(0);
    });

    it('still fails when the forecast itself is refused', async () => {
        mockApi({ forecast: () => Promise.reject(new Error('HTTP 403')) });
        await expect(new MFProvider().getWeather(LOCATION)).rejects.toThrow('HTTP 403');
    });
});
