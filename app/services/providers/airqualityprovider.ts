import { WeatherLocation } from '../api';
import { Provider } from './provider';
import { AirQualityData } from './weather';

/** What a caller of the broadcast API (QUERY_PROVIDERS) may know of an air quality provider before asking. */
export interface AqiProviderInfo {
    /** Id of the scale of the `aqi` values the provider's data ends with; absent: the app's own scale (AQI_SCALE). */
    scale?: string;
    /** Pollutant keys of the items (`pollutants`), each with its own unit. */
    pollutants?: string[];
    /** The data also carries `pollens`. */
    pollens?: boolean;
    coverage: 'global' | 'regional';
    /** Where a regional provider has data (English, not localized). */
    coverageNote?: string;
}

export abstract class AirQualityProvider extends Provider {
    abstract getAirQuality(
        weatherLocation: WeatherLocation,
        options?: { model?: string; warnings?: boolean; minutely?: boolean; hourly?: boolean; current?: boolean; forceModel?: boolean }
    ): Promise<AirQualityData>;
    getAqiInfo?(): AqiProviderInfo;
}
