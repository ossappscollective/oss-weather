import { ApplicationSettings } from '@nativescript/core';
import { WeatherDataType, weatherDataIconColors } from '~/helpers/formatter';
import { getStartOfDay, lang, lc, titlecase } from '~/helpers/locale';
import { RequestResult, WeatherLocation, request } from '~/services/api';
import { AlertSeverity, colorFromSeverity, hexFromChannels } from '~/services/providers/alerts';
import { GetWeatherOptions, WeatherProvider } from '~/services/providers/weatherprovider';
import { Alert, Currently, DailyData, Hourly, WeatherData } from '~/services/providers/weather';
import { FEELS_LIKE_TEMPERATURE, NB_DAYS_FORECAST, NB_HOURS_FORECAST } from '~/helpers/constants';
import { prefs } from '~/services/preferences';
import { AirQualityProvider } from '~/services/providers/airqualityprovider';
import { AirQualityData } from '~/services/providers/weather';
import { Pollutants } from '~/services/airQualityData';
import { blank } from '~/utils/blank';

/** `alerts/v1/geoposition` — only served on the paid AccuWeather plans. */
export interface AccuWeatherAlert {
    AlertID: number;
    Description?: {
        Localized?: string;
        English?: string;
    };
    Category?: string;
    /** 1 (most severe) to 5 */
    Priority: number;
    Type?: string;
    Level?: string;
    Color?: {
        Red: number;
        Green: number;
        Blue: number;
        Hex?: string;
    };
    Source?: string;
    SourceId?: number;
    Area?: AccuWeatherAlertArea[];
}

export interface AccuWeatherAlertArea {
    /** seconds */
    EpochStartTime?: number;
    /** seconds */
    EpochEndTime?: number;
    Text?: string;
    Summary?: string;
}

// Map AccuWeather icon codes to OpenWeatherMap-style icon codes for compatibility
// AccuWeather uses 1-44 icon codes, we need to map to OWM style (e.g., 200-800)
function mapAccuWeatherIcon(accuIcon: number, isDayTime: boolean): number {
    // Mapping AccuWeather icons to approximate OWM equivalents
    // https://developer.accuweather.com/weather-icons
    // Note: Some icon codes (9, 10, 27, 28) are not documented in AccuWeather API
    const iconMap: { [key: number]: number } = {
        1: 800, // Sunny -> Clear
        2: 800, // Mostly Sunny -> Clear
        3: 801, // Partly Sunny -> Few clouds
        4: 802, // Intermittent Clouds -> Scattered clouds
        5: 802, // Hazy Sunshine -> Scattered clouds
        6: 803, // Mostly Cloudy -> Broken clouds
        7: 804, // Cloudy -> Overcast
        8: 804, // Dreary (Overcast) -> Overcast
        11: 701, // Fog
        12: 500, // Showers
        13: 500, // Mostly Cloudy w/ Showers
        14: 500, // Partly Sunny w/ Showers
        15: 200, // T-Storms
        16: 200, // Mostly Cloudy w/ T-Storms
        17: 200, // Partly Sunny w/ T-Storms
        18: 501, // Rain
        19: 600, // Flurries
        20: 600, // Mostly Cloudy w/ Flurries
        21: 600, // Partly Sunny w/ Flurries
        22: 601, // Snow
        23: 601, // Mostly Cloudy w/ Snow
        24: 612, // Ice
        25: 611, // Sleet
        26: 511, // Freezing Rain
        29: 616, // Rain and Snow
        30: 503, // Hot
        31: 903, // Cold
        32: 905, // Windy
        33: 800, // Clear (night)
        34: 800, // Mostly Clear (night)
        35: 801, // Partly Cloudy (night)
        36: 802, // Intermittent Clouds (night)
        37: 701, // Hazy Moonlight
        38: 803, // Mostly Cloudy (night)
        39: 520, // Partly Cloudy w/ Showers (night)
        40: 520, // Mostly Cloudy w/ Showers (night)
        41: 211, // Partly Cloudy w/ T-Storms (night)
        42: 211, // Mostly Cloudy w/ T-Storms (night)
        43: 600, // Mostly Cloudy w/ Flurries (night)
        44: 601 // Mostly Cloudy w/ Snow (night)
    };

    return iconMap[accuIcon] || 800;
}

const API_KEY_SETTING = 'accuWeatherApiKey';

export class AccuWeatherProvider extends WeatherProvider {
    static id = 'accuweather';
    id = AccuWeatherProvider.id;
    static accuWeatherApiKey = AccuWeatherProvider.readAccuWeatherApiKeySetting();

    public static getSettings() {
        return [
            {
                type: 'prompt',
                valueType: 'string',
                id: 'setting',
                key: API_KEY_SETTING,
                onClear: () => AccuWeatherProvider.setApiKey(null),
                default: () => AccuWeatherProvider.accuWeatherApiKey,
                description: lc('api_key_required'),
                title: lc('api_key')
            }
        ];
    }

    private static async fetch<T = any>(endpoint: string, queryParams: any = {}) {
        return request<T>({
            url: `https://dataservice.accuweather.com/${endpoint}`,
            method: 'GET',
            queryParams: {
                apikey: AccuWeatherProvider.accuWeatherApiKey,
                language: lang,
                details: true,
                metric: true,
                ...queryParams
            },
            headers: {
                'Cache-Control': `max-age=${60 * 5}`
            }
        });
    }

    private static async getLocationKey(lat: number, lon: number): Promise<string> {
        const result = await AccuWeatherProvider.fetch<any>(`locations/v1/cities/geoposition/search`, {
            q: `${lat},${lon}`
        });
        return result.content.Key;
    }

    /** `alerts/v1/geoposition` is only served on the paid plans: never fail the whole forecast on it. */
    public override async getAlerts(weatherLocation: WeatherLocation, options?: GetWeatherOptions): Promise<Alert[]> {
        const coords = weatherLocation.coord;
        const result = await AccuWeatherProvider.fetch<AccuWeatherAlert[]>('alerts/v1/geoposition', { q: `${coords.lat},${coords.lon}` }).catch((): RequestResult<AccuWeatherAlert[]> => null);
        return buildAccuAlerts(result?.content);
    }

    public override async getWeather(weatherLocation: WeatherLocation, { current, minutely, warnings }: { warnings?: boolean; minutely?: boolean; current?: boolean } = {}) {
        const coords = weatherLocation.coord;
        const feelsLikeTemperatures = ApplicationSettings.getBoolean('feels_like_temperatures', FEELS_LIKE_TEMPERATURE);
        const forecast_days = ApplicationSettings.getNumber('forecast_nb_days', NB_DAYS_FORECAST);
        const forecast_hours = ApplicationSettings.getNumber('forecast_nb_hours', NB_HOURS_FORECAST);

        // Get location key for AccuWeather
        const locationKey = await AccuWeatherProvider.getLocationKey(coords.lat, coords.lon);

        // Fetch current conditions
        const currentResult = await AccuWeatherProvider.fetch<any[]>(`currentconditions/v1/${locationKey}`);
        const currentConditions = currentResult.content[0];

        // Fetch hourly forecast (12 hours)
        const hourlyResult = await AccuWeatherProvider.fetch<any[]>(`forecasts/v1/hourly/12hour/${locationKey}`);

        // Fetch daily forecast (5 days)
        const dailyResult = await AccuWeatherProvider.fetch<any>(`forecasts/v1/daily/5day/${locationKey}`);

        const alerts = warnings !== false ? await this.getAlerts(weatherLocation, { warnings }) : [];

        const weatherData: WeatherData = {
            time: Date.now(),
            currently: weatherDataIconColors(
                Object.assign(blank<Currently>(), {
                    time: currentConditions.EpochTime * 1000,
                    temperature: feelsLikeTemperatures ? currentConditions.RealFeelTemperature.Metric.Value : currentConditions.Temperature.Metric.Value,
                    apparentTemperature: currentConditions.RealFeelTemperature.Metric.Value,
                    usingFeelsLike: feelsLikeTemperatures,
                    sealevelPressure: currentConditions.Pressure.Metric.Value,
                    relativeHumidity: currentConditions.RelativeHumidity,
                    dewpoint: currentConditions.DewPoint.Metric.Value,
                    cloudCover: currentConditions.CloudCover,
                    // AccuWeather returns wind speeds in km/h when metric=true, no conversion needed
                    windSpeed: currentConditions.Wind.Speed.Metric.Value,
                    windGust: currentConditions.WindGust?.Speed.Metric.Value || 0,
                    windBearing: currentConditions.Wind.Direction.Degrees,
                    uvIndex: currentConditions.UVIndex,
                    isDay: currentConditions.IsDayTime,
                    iconId: mapAccuWeatherIcon(currentConditions.WeatherIcon, currentConditions.IsDayTime),
                    description: titlecase(currentConditions.WeatherText)
                }),
                WeatherDataType.CURRENT,
                coords
            ),
            daily: {
                data: dailyResult.content.DailyForecasts.slice(0, forecast_days).map((data) => {
                    const day = blank<DailyData>();
                    day.time = getStartOfDay(data.EpochDate * 1000, weatherLocation.timezone).valueOf();
                    day.isDay = true;
                    day.iconId = mapAccuWeatherIcon(data.Day.Icon, true);
                    day.description = titlecase(data.Day.IconPhrase);
                    // AccuWeather returns wind speeds in km/h when metric=true, no conversion needed
                    day.windSpeed = Math.round(data.Day.Wind.Speed.Value);
                    day.windGust = Math.round(data.Day.WindGust?.Speed.Value || 0);
                    day.temperatureMin = data.Temperature.Minimum.Value;
                    day.temperatureMax = data.Temperature.Maximum.Value;
                    day.apparentTemperature = data.RealFeelTemperature.Maximum.Value;

                    day.precipProbability = data.Day.PrecipitationProbability;
                    day.cloudCover = data.Day.CloudCover || 0;
                    day.windBearing = data.Day.Wind.Direction.Degrees;

                    const rainAmount = data.Day.Rain?.Value || 0;
                    const snowAmount = data.Day.Snow?.Value || 0;
                    day.precipAccumulation = rainAmount + snowAmount;
                    day.rain = rainAmount;
                    day.snowfall = snowAmount;

                    if (data.Sun) {
                        day.sunriseTime = data.Sun.EpochRise * 1000;
                        day.sunsetTime = data.Sun.EpochSet * 1000;
                    }

                    // Get AQI if available
                    if (data.AirAndPollen) {
                        const aqiData = data.AirAndPollen.find((item) => item.Name === 'AirQuality');
                        if (aqiData) {
                            day.aqi = aqiData.Value;
                        }
                    }

                    weatherDataIconColors(day, WeatherDataType.DAILY, coords, rainAmount, snowAmount);

                    return day;
                })
            },
            minutely: {
                data: []
            },
            hourly: undefined,
            alerts
        };

        if (hourlyResult.content) {
            const hourlyLastIndex = Math.min(hourlyResult.content.length, forecast_hours) - 1;
            weatherData.hourly = hourlyResult.content.slice(0, hourlyLastIndex + 1).map((data, index) => {
                const hour = blank<Hourly>();
                hour.time = data.EpochDateTime * 1000;
                hour.isDay = data.IsDaylight;
                hour.iconId = mapAccuWeatherIcon(data.WeatherIcon, data.IsDaylight);
                hour.description = titlecase(data.IconPhrase);
                // AccuWeather returns wind speeds in km/h when metric=true, no conversion needed
                hour.windSpeed = Math.round(data.Wind.Speed.Value);
                hour.windGust = Math.round(data.WindGust?.Speed.Value || 0);
                hour.temperature = feelsLikeTemperatures ? data.RealFeelTemperature.Value : data.Temperature.Value;
                hour.apparentTemperature = data.RealFeelTemperature.Value;
                hour.usingFeelsLike = feelsLikeTemperatures;
                hour.uvIndex = data.UVIndex;

                hour.windBearing = data.Wind.Direction.Degrees;

                const rainAmount = data.Rain?.Value || 0;
                const snowAmount = data.Snow?.Value || 0;
                hour.rain = rainAmount;
                hour.snowfall = snowAmount;
                hour.precipAccumulation = rainAmount + snowAmount;
                hour.precipProbability = data.PrecipitationProbability;

                if (data.RainProbability || data.SnowProbability || data.IceProbability) {
                    hour.precipProbabilities = {
                        rain: data.RainProbability || 0,
                        snow: data.SnowProbability || 0,
                        ice: data.IceProbability || 0
                    };
                }

                hour.cloudCover = data.CloudCover;
                hour.relativeHumidity = data.RelativeHumidity;
                hour.dewpoint = data.DewPoint.Value;

                weatherDataIconColors(hour, WeatherDataType.HOURLY, coords, rainAmount, snowAmount);

                return hour;
            });
        }

        return weatherData;
    }

    static readAccuWeatherApiKeySetting() {
        let key = ApplicationSettings.getString(API_KEY_SETTING);
        if (!key || key?.length === 0) {
            ApplicationSettings.remove(API_KEY_SETTING);
            key = null;
        }
        return key?.trim();
    }

    public static setApiKey(apiKey: string) {
        AccuWeatherProvider.accuWeatherApiKey = apiKey?.trim();
        if (AccuWeatherProvider.accuWeatherApiKey?.length) {
            ApplicationSettings.setString(API_KEY_SETTING, AccuWeatherProvider.accuWeatherApiKey);
        } else {
            ApplicationSettings.remove(API_KEY_SETTING);
        }
    }

    public static requiresApiKey() {
        return true;
    }
    public static hasApiKey() {
        return !!AccuWeatherProvider.accuWeatherApiKey && AccuWeatherProvider.accuWeatherApiKey.length && AccuWeatherProvider.accuWeatherApiKey !== ACCUWEATHER_DEFAULT_KEY;
    }

    public static getApiKey() {
        return AccuWeatherProvider.accuWeatherApiKey;
    }
}

prefs.on(`key:${API_KEY_SETTING}`, (event) => {
    AccuWeatherProvider.accuWeatherApiKey = AccuWeatherProvider.readAccuWeatherApiKeySetting();
});

// Air Quality Provider implementation
export class AccuWeatherAQIProvider extends AirQualityProvider {
    static id = 'accuweather_aqi';
    id = AccuWeatherAQIProvider.id;

    constructor() {
        super();
    }

    static getUrl() {
        return 'https://accuweather.com';
    }

    private static async fetch<T = any>(endpoint: string, queryParams: any = {}) {
        return request<T>({
            url: `https://dataservice.accuweather.com/${endpoint}`,
            method: 'GET',
            queryParams: {
                apikey: AccuWeatherProvider.accuWeatherApiKey,
                details: true,
                ...queryParams
            },
            headers: {
                'Cache-Control': `max-age=${60 * 5}`
            }
        });
    }

    private static async getLocationKey(lat: number, lon: number): Promise<string> {
        const result = await AccuWeatherAQIProvider.fetch<any>(`locations/v1/cities/geoposition/search`, {
            q: `${lat},${lon}`
        });
        return result.content.Key;
    }

    public override async getAirQuality(
        weatherLocation: WeatherLocation,
        options?: { model?: string; warnings?: boolean; minutely?: boolean; hourly?: boolean; current?: boolean; forceModel?: boolean }
    ): Promise<AirQualityData> {
        const coords = weatherLocation.coord;
        const locationKey = await AccuWeatherAQIProvider.getLocationKey(coords.lat, coords.lon);

        // Fetch air quality observations
        const aqResult = await AccuWeatherAQIProvider.fetch<any[]>(`airquality/v2/observations/${locationKey}`);

        const currentAQ = aqResult.content[0];

        const airQuality: AirQualityData = {
            time: Date.now(),
            hourly: []
        };

        if (currentAQ) {
            airQuality.currently = {
                time: currentAQ.EpochDateTime * 1000,
                aqi: currentAQ.Index,
                pollutants: {}
            };

            // Map pollutants if available
            if (currentAQ.ParticulateMatter2_5 !== undefined) {
                airQuality.currently.pollutants[Pollutants.PM25] = {
                    unit: 'μg/m³',
                    value: currentAQ.ParticulateMatter2_5
                };
            }
            if (currentAQ.ParticulateMatter10 !== undefined) {
                airQuality.currently.pollutants[Pollutants.PM10] = {
                    unit: 'μg/m³',
                    value: currentAQ.ParticulateMatter10
                };
            }
            if (currentAQ.Ozone !== undefined) {
                airQuality.currently.pollutants[Pollutants.O3] = {
                    unit: 'μg/m³',
                    value: currentAQ.Ozone
                };
            }
            if (currentAQ.CarbonMonoxide !== undefined) {
                airQuality.currently.pollutants[Pollutants.CO] = {
                    unit: 'μg/m³',
                    value: currentAQ.CarbonMonoxide
                };
            }
            if (currentAQ.NitrogenDioxide !== undefined) {
                airQuality.currently.pollutants[Pollutants.NO2] = {
                    unit: 'μg/m³',
                    value: currentAQ.NitrogenDioxide
                };
            }
            if (currentAQ.SulfurDioxide !== undefined) {
                airQuality.currently.pollutants[Pollutants.SO2] = {
                    unit: 'μg/m³',
                    value: currentAQ.SulfurDioxide
                };
            }
        }

        return airQuality;
    }
}

// AccuWeather alert mapping
function severityFromPriority(priority: number): AlertSeverity {
    switch (priority) {
        case 1:
            return AlertSeverity.EXTREME;
        case 2:
            return AlertSeverity.SEVERE;
        case 3:
            return AlertSeverity.MODERATE;
        case 4:
        case 5:
            return AlertSeverity.MINOR;
        default:
            return AlertSeverity.UNKNOWN;
    }
}

export function buildAccuAlerts(results: AccuWeatherAlert[]): Alert[] {
    if (!results?.length) {
        return [];
    }
    return results.map((result) => {
        const severity = severityFromPriority(result.Priority);
        const area = result.Area?.[0];
        const color = result.Color;
        return {
            sender_name: result.Source,
            event: result.Description?.Localized,
            start: area?.EpochStartTime ? area.EpochStartTime * 1000 : undefined,
            end: area?.EpochEndTime ? area.EpochEndTime * 1000 : undefined,
            description: area?.Text,
            severity,
            color: color ? hexFromChannels(color.Red, color.Green, color.Blue) : colorFromSeverity(severity)
        };
    });
}
