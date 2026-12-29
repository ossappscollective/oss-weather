// Pure part of the app's broadcast API (QUERY_WEATHER / QUERY_PROVIDERS, docs/INTEGRATIONS.md): reading and checking the extras of a request, and building the answer envelope.
// No NativeScript import here, so it runs under vitest. Everything that arrives in an intent is untrusted: ids must look like ids, numbers are range-checked, lengths are capped.

/** Version of the contract. Bump it when an extra or an answer field changes meaning (adding one does not need it). */
export const QUERY_API_VERSION = 1;

export const QUERY_ERROR_CODES = ['unknown_provider', 'needs_api_key', 'unsupported_location', 'unsupported_request', 'no_location', 'internal'] as const;
export type QueryErrorCode = (typeof QUERY_ERROR_CODES)[number];

/** An error the caller can act on. Its text is the code: no place, no stack, nothing a caller could not already know. */
export class QueryError extends Error {
    constructor(public readonly code: QueryErrorCode) {
        super(code);
    }
}

/** The part of android.content.Intent that is read (so a test can pass a fake). */
export interface IntentExtras {
    hasExtra(name: string): boolean;
    getStringExtra(name: string): string | null;
    getBooleanExtra(name: string, defaultValue: boolean): boolean;
    getFloatExtra(name: string, defaultValue: number): number;
    getIntExtra(name: string, defaultValue: number): number;
}

export type QueryInclude = 'aqi' | 'marine' | 'minutely' | 'alerts';
const INCLUDES: readonly QueryInclude[] = ['aqi', 'marine', 'minutely', 'alerts'];

export interface WeatherQuery {
    id: string | null;
    /** The app that asked and gets the answer; without a valid one nothing is sent (an answer to "everybody" would leak the place). */
    receivingPackage: string | null;
    /** null: the app's own place (PR-1). */
    place: { lat: number; lon: number } | null;
    provider?: string;
    model?: string;
    forceModel: boolean;
    aqiProvider?: string;
    marineProvider?: string;
    include: QueryInclude[];
    /** Given together with `timezone`, they replace the reverse geocoding of the position. */
    name?: string;
    timezone?: string;
    ignoreCache: boolean;
    /** Milliseconds a cached answer may be used for (0: the app's default). */
    maxAgeMs: number;
}

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
const TIMEZONE = /^[A-Za-z0-9_+/-]{1,64}$/;
const PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
const NAME_MAX_CHARS = 80;
export const MAX_AGE_LIMIT_SECONDS = 6 * 3600;

function token(extras: IntentExtras, key: string): string | undefined {
    const value = extras.getStringExtra(key);
    if (value === null || value === undefined) {
        return undefined;
    }
    if (!TOKEN.test(value)) {
        throw new QueryError('unsupported_request');
    }
    return value;
}

/** Who asked and how to answer: read first, so that even a request that is refused gets its error back. Never throws. */
export function readRequester(extras: IntentExtras): { id: string | null; receivingPackage: string | null } {
    const id = extras.getStringExtra('id');
    const requester = extras.getStringExtra('package');
    return {
        id: id !== null && id !== undefined && id.length > 0 && id.length <= 128 ? id : null,
        receivingPackage: requester !== null && requester !== undefined && requester.length <= 200 && PACKAGE.test(requester) ? requester : null
    };
}

/** Reads and checks the extras of a QUERY_WEATHER request. Throws QueryError for a request that cannot be answered. */
export function readWeatherQuery(extras: IntentExtras): WeatherQuery {
    const query: WeatherQuery = {
        ...readRequester(extras),
        place: null,
        forceModel: extras.getBooleanExtra('force_model', false),
        include: [],
        ignoreCache: extras.getBooleanExtra('ignore_cache', false),
        maxAgeMs: 0
    };
    // a place needs both numbers; with none the app answers for its own place, with one it is a mistake (the old code read a missing one as -1)
    const hasLat = extras.hasExtra('lat');
    const hasLon = extras.hasExtra('lon');
    if (hasLat !== hasLon) {
        throw new QueryError('unsupported_location');
    }
    if (hasLat) {
        const lat = extras.getFloatExtra('lat', Number.NaN);
        const lon = extras.getFloatExtra('lon', Number.NaN);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            throw new QueryError('unsupported_location');
        }
        query.place = { lat, lon };
    }
    query.provider = token(extras, 'provider');
    query.model = token(extras, 'model');
    query.aqiProvider = token(extras, 'aqi_provider');
    query.marineProvider = token(extras, 'marine_provider');
    const include = extras.getStringExtra('include');
    if (include) {
        const parts = include.split(',').map((part) => part.trim());
        if (parts.length > INCLUDES.length || !parts.every((part): part is QueryInclude => (INCLUDES as readonly string[]).includes(part))) {
            throw new QueryError('unsupported_request');
        }
        query.include = [...new Set(parts)];
    }
    const name = extras.getStringExtra('name');
    if (name) {
        // control characters and over-long names are dropped, not trusted: the app then geocodes by itself
        if (name.length <= NAME_MAX_CHARS && !/\p{Cc}/u.test(name) && name.trim().length > 0) {
            query.name = name.trim();
        }
    }
    const timezone = extras.getStringExtra('timezone');
    if (timezone && TIMEZONE.test(timezone)) {
        query.timezone = timezone;
    }
    const maxAge = extras.getIntExtra('max_age', 0);
    if (maxAge > 0) {
        query.maxAgeMs = Math.min(maxAge, MAX_AGE_LIMIT_SECONDS) * 1000;
    }
    return query;
}

export interface EnvelopeInput {
    provider: string;
    model?: string;
    aqiProvider?: string;
    marineProvider?: string;
    location: { name?: string; lat: number; lon: number; timezone?: string; timezoneOffsetHours?: number };
    attribution?: { name: string; url?: string; license?: string };
    /** The scale of the `aqi` values of the items ('eaqi', 'atmo', ...), and that `usAqi` next to it is US EPA. */
    aqi?: { provider: string; scale: string };
    /** `undefined`: the marine part was not asked. `[]`: asked, the point has no tide. */
    tides?: { time: number; height: number; type: 'high' | 'low'; coef?: number }[];
}

const finiteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** The `payload` of the answer. The items stay in `weather` (they are not repeated here). Fields without a value are left out. */
export function buildEnvelope(input: EnvelopeInput): Record<string, unknown> {
    const location: Record<string, unknown> = { lat: input.location.lat, lon: input.location.lon };
    if (input.location.name) location.name = input.location.name;
    if (input.location.timezone) location.timezone = input.location.timezone;
    // seconds (the items carry whole hours)
    if (finiteNumber(input.location.timezoneOffsetHours)) location.timezoneOffset = Math.round(input.location.timezoneOffsetHours * 3600);
    const envelope: Record<string, unknown> = { schema: 1, apiVersion: QUERY_API_VERSION, provider: input.provider, location };
    if (input.model) envelope.model = input.model;
    if (input.aqiProvider) envelope.aqiProvider = input.aqiProvider;
    if (input.marineProvider) envelope.marineProvider = input.marineProvider;
    if (input.attribution) envelope.attribution = input.attribution;
    if (input.aqi) envelope.aqi = input.aqi;
    if (input.tides) {
        // flat, whole window, oldest first; height in metres above mean sea level
        const seen = new Set<number>();
        envelope.tides = input.tides
            .filter((tide) => finiteNumber(tide.time) && finiteNumber(tide.height) && (tide.type === 'high' || tide.type === 'low'))
            // the same extreme may come from the window and from its day: one per time
            .filter((tide) => !seen.has(tide.time) && !!seen.add(tide.time))
            .sort((a, b) => a.time - b.time)
            .map((tide) => (finiteNumber(tide.coef) ? { time: tide.time, height: tide.height, type: tide.type, coef: tide.coef } : { time: tide.time, height: tide.height, type: tide.type }));
    }
    return envelope;
}
