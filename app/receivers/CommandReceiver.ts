import { ApplicationSettings } from '@nativescript/core';
import { SETTINGS_WEATHER_LOCATION } from '~/helpers/constants';
import { queryTimezone } from '~/helpers/favorites';
import { getProviderClass, getProviderKeys, type ProviderKind } from '~/modules/registry';
import { WeatherLocation, geocodeAddress, networkService, prepareItems } from '~/services/api';
import { getTimezoneOffset } from '~/utils/time/utcOffset';
import { getAirQuality, getAqiProviderType, getCachedWeather, getMarineProviderType, getMarineWeather, getProviderType, getWeather } from '~/services/providers/weatherproviderfactory';
import { GetWeatherOptions } from '~/services/providers/weatherprovider';
import { mergeWeatherData } from '~/services/weatherData';
import { WeatherData } from '~/services/providers/weather';
import { aqiScaleOf, buildProviderCatalog } from './providerCatalog';
import { QueryError, type AqiPart, type QueryErrorCode, type WeatherQuery, aqiPart, buildEnvelope, readRequester, readWeatherQuery } from './queryRequest';

// The broadcast API of the app (docs/INTEGRATIONS.md): QUERY_WEATHER answers with a forecast on QUERY_WEATHER_RESULT, QUERY_PROVIDERS with the catalog of providers and models on
// QUERY_PROVIDERS_RESULT. Every request is answered exactly once and only to the package that named itself in the `package` extra; the `id` is echoed. An error carries a short `error_code`
// (never the place or a stack). The receiver keeps the broadcast alive with goAsync() until the answer is sent (a process that was started for this broadcast is not reclaimed before).

const MAX_WEATHER_CHARS = 450_000;
// A broadcast that is not finished in about a minute is killed with its process (ANR). Answer an error before that instead of leaving the caller to its own timeout.
const ANSWER_TIMEOUT_MS = 45_000;

function requireProvider(kind: ProviderKind, id: string): string {
    if (!getProviderKeys(kind).includes(id)) {
        throw new QueryError('unknown_provider');
    }
    const providerClass = getProviderClass(kind, id);
    if (providerClass.requiresApiKey() && !providerClass.hasApiKey()) {
        throw new QueryError('needs_api_key');
    }
    return id;
}

function knownTimezone(timezone: string) {
    return Array.from(java.util.TimeZone.getAvailableIDs()).includes(timezone);
}

/** The place the app itself shows (PR-1: a query without lat/lon). */
function ownLocation(): WeatherLocation {
    try {
        const stored = JSON.parse(ApplicationSettings.getString(SETTINGS_WEATHER_LOCATION, 'null'));
        const lat = stored?.coord?.lat;
        const lon = stored?.coord?.lon;
        if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
            return { ...stored, name: typeof stored.name === 'string' ? stored.name : '', coord: { lat, lon } };
        }
    } catch {}
    throw new QueryError('no_location');
}

async function resolveLocation(query: WeatherQuery): Promise<WeatherLocation> {
    let location: WeatherLocation;
    if (query.place === null) {
        location = ownLocation();
    } else if (query.name) {
        // the name came with the request: the position is not sent to a geocoder
        location = { name: query.name, sys: {}, coord: query.place };
    } else {
        try {
            location = await geocodeAddress(query.place);
        } catch {
            location = { name: `${query.place.lat.toFixed(2)},${query.place.lon.toFixed(2)}`, sys: {}, coord: query.place };
        }
    }
    if (query.timezone && knownTimezone(query.timezone)) {
        location.timezone = query.timezone;
        location.timezoneOffset = getTimezoneOffset(query.timezone);
    } else if (!location.timezone) {
        try {
            Object.assign(location, await queryTimezone(location));
        } catch {
            // the answer then carries no zone: the caller estimates it
        }
    }
    return location;
}

async function answerWeather(query: WeatherQuery) {
    // everything that can be refused is checked before the first request leaves the phone
    const providerType = query.provider ? requireProvider('weather', query.provider) : getProviderType();
    const aqiProvider = query.include.includes('aqi') ? (query.aqiProvider ? requireProvider('aqi', query.aqiProvider) : getAqiProviderType()) : undefined;
    const marineProvider = query.include.includes('marine') ? (query.marineProvider ? requireProvider('marine', query.marineProvider) : getMarineProviderType()) : undefined;
    const providerClass = getProviderClass('weather', providerType);
    const provider = providerClass.getInstance();
    const options: GetWeatherOptions & { ignoreCache?: boolean } = {};
    if (query.model !== undefined) {
        if (!Object.prototype.hasOwnProperty.call(provider.getModels() ?? {}, query.model)) {
            throw new QueryError('unsupported_request');
        }
        options.model = query.model;
        if (query.forceModel) {
            options.forceModel = true;
        }
    }
    if (query.include.includes('minutely')) {
        options.minutely = true;
    }
    if (query.include.includes('alerts')) {
        options.warnings = true;
    }
    if (query.ignoreCache) {
        options.ignoreCache = true;
    }
    const location = await resolveLocation(query);
    networkService.start(); // ensure it is started
    const data: WeatherData = (!query.ignoreCache && query.maxAgeMs > 0 ? getCachedWeather('main', provider.id, location, options, query.maxAgeMs) : null) ?? (await getWeather(location, options, providerType));

    // the optional parts: a failure leaves the forecast without them
    let usedAqiProvider: string | undefined;
    let aqi: AqiPart | undefined;
    if (aqiProvider) {
        try {
            mergeWeatherData(data, await getAirQuality(aqiProvider, location, { ignoreCache: query.ignoreCache }));
            usedAqiProvider = aqiProvider;
            aqi = aqiPart(aqiProvider, aqiScaleOf(aqiProvider), data, Date.now());
        } catch {}
    }
    let usedMarineProvider: string | undefined;
    let tides: { time: number; height: number; type: 'high' | 'low'; coef?: number }[] | undefined;
    if (marineProvider) {
        try {
            const marine = await getMarineWeather(marineProvider, location, { ignoreCache: query.ignoreCache });
            usedMarineProvider = marineProvider;
            tides = [];
            if (marine) {
                mergeWeatherData(data, marine);
                tides = [...(marine.tides ?? []), ...(marine.daily?.data ?? []).flatMap((day) => day.tides ?? [])];
            }
        } catch {}
    }

    const items = JSON.stringify(prepareItems(location, data));
    if (items.length > MAX_WEATHER_CHARS) {
        throw new QueryError('internal');
    }
    const license = providerClass.getLicense?.();
    const envelope = buildEnvelope({
        provider: providerType,
        model: options.model ?? provider.getDefaultModel(),
        aqiProvider: usedAqiProvider,
        marineProvider: usedMarineProvider,
        location: { name: location.name, lat: location.coord.lat, lon: location.coord.lon, timezone: location.timezone, timezoneOffsetHours: location.timezoneOffset },
        attribution: { name: provider.getName(), url: providerClass.getUrl(), ...(license ? { license } : {}) },
        aqi,
        tides
    });
    return { items, payload: JSON.stringify(envelope) };
}

function appVersionCode(context: android.content.Context): number {
    try {
        const info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
        return android.os.Build.VERSION.SDK_INT >= 28 ? Number(info.getLongVersionCode()) : info.versionCode;
    } catch {
        return -1;
    }
}

@JavaProxy('__PACKAGE__.CommandReceiver')
@NativeClass
export class CommandReceiver extends android.content.BroadcastReceiver {
    onReceive(context: android.content.Context, intent: android.content.Intent) {
        const action = intent.getAction();
        if (action !== `${__APP_ID__}.QUERY_WEATHER` && action !== `${__APP_ID__}.QUERY_PROVIDERS`) {
            return;
        }
        // goAsync() is a call of the generated metadata, which lists only the classes the app uses (App_Resources/Android/native-api-usage.json): without PendingResult in that list it throws NoSuchMethodError and the
        // whole receiver crashes (found on a device with the release build). Whatever happens, the request is still answered: only the guarantee that the process outlives onReceive is lost.
        let pending: android.content.BroadcastReceiver.PendingResult | undefined;
        try {
            pending = this.goAsync();
        } catch {}
        this.handle(context, intent, action === `${__APP_ID__}.QUERY_PROVIDERS`)
            .catch(() => {})
            .finally(() => {
                try {
                    pending?.finish();
                } catch {}
            });
    }

    private async handle(context: android.content.Context, intent: android.content.Intent, providers: boolean) {
        const requester = readRequester(intent);
        if (!requester.receivingPackage) {
            // nobody to answer to: an answer to "everybody" would leak the place
            return;
        }
        const resultAction = `${__APP_ID__}.${providers ? 'QUERY_PROVIDERS_RESULT' : 'QUERY_WEATHER_RESULT'}`;
        let answered = false;
        const send = (fill: (response: android.content.Intent) => void) => {
            if (answered) {
                return;
            }
            answered = true;
            const response = new android.content.Intent(resultAction);
            if (requester.id) {
                response.putExtra('id', requester.id);
            }
            fill(response);
            response.setPackage(requester.receivingPackage);
            context.sendBroadcast(response);
        };
        const sendError = (code: QueryErrorCode) =>
            send((response) => {
                response.putExtra('error', code);
                response.putExtra('error_code', code);
            });
        try {
            if (providers) {
                const catalog = JSON.stringify(buildProviderCatalog(appVersionCode(context)));
                send((response) => response.putExtra('catalog', catalog));
                return;
            }
            let timer: ReturnType<typeof setTimeout> | undefined;
            const timeout = new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new QueryError('internal')), ANSWER_TIMEOUT_MS);
            });
            const answer = await Promise.race([answerWeather(readWeatherQuery(intent)), timeout]).finally(() => clearTimeout(timer));
            send((response) => {
                response.putExtra('weather', answer.items);
                response.putExtra('payload', answer.payload);
            });
        } catch (error) {
            sendError(error instanceof QueryError ? error.code : 'internal');
        }
    }
}
