import { ApplicationSettings } from '@nativescript/core';
import { FEELS_LIKE_TEMPERATURE, NB_DAYS_FORECAST, NB_HOURS_FORECAST } from '~/helpers/constants';
import { WeatherDataType, weatherDataIconColors } from '~/helpers/formatter';
import { getStartOfDay, lang, lc, titlecase } from '~/helpers/locale';
import { WeatherLocation, request } from '~/services/api';
import { prefs } from '~/services/preferences';
import { Alert as OWMAlert, CityWeather, Coord, OneCallResult } from './openweathermap';
import { AlertSeverity } from '~/services/providers/alerts';
import { Alert, Currently, DailyData, Hourly, WeatherData } from '~/services/providers/weather';
import { GetWeatherOptions, WeatherProvider } from '~/services/providers/weatherprovider';
import { blank } from '~/utils/blank';

const API_KEY_SETTING = 'owmApiKey';

export class OWMProvider extends WeatherProvider {
    static id = 'openweathermap';
    id = OWMProvider.id;
    static owmApiKey = OWMProvider.readOwmApiKeySetting();

    constructor() {
        super();
    }
    public static getSettings() {
        return [
            {
                type: 'prompt',
                valueType: 'string',
                id: 'setting',
                key: API_KEY_SETTING,
                onClear: () => OWMProvider.setApiKey(null),
                default: () => OWMProvider.owmApiKey,
                description: lc('owm_api_key_required_description'),
                title: lc('owm_api_key')
            },
            {
                id: 'setting',
                valueType: 'string',
                key: 'owm_one_call_version',
                title: lc('owm_one_call_version'),
                values: [
                    { value: '2.5', title: '2.5' },
                    { value: '3.0', title: '3.0' }
                ],
                rightValue: () => ApplicationSettings.getString('owm_one_call_version', '3.0')
            }
        ];
    }

    private static async fetch<T = any>(apiVersion: string, apiName: string, queryParams: OWMParams = {}) {
        return request<T>({
            url: `https://api.openweathermap.org/data/${apiVersion}/${apiName}`,
            method: 'GET',
            queryParams: {
                lang,
                units: 'metric',
                appid: OWMProvider.owmApiKey,
                ...queryParams
            },
            headers: {
                'Cache-Control': `max-age=${60 * 5}`
            }
        });
    }

    private static fetchOneCall(coords: Coord) {
        const onecallVersion = ApplicationSettings.getString('owm_one_call_version', '3.0');
        return OWMProvider.fetch<OneCallResult>(onecallVersion, 'onecall', coords);
    }

    /**
     * One Call ships the alerts along with the forecast.
     *
     * @param onecall the payload when `getWeather` already fetched it
     */
    public override async getAlerts(weatherLocation: WeatherLocation, options?: GetWeatherOptions, onecall?: OneCallResult): Promise<Alert[]> {
        const forecast = onecall ?? (await OWMProvider.fetchOneCall(weatherLocation.coord))?.content;
        return buildOwmAlerts(forecast?.alerts);
    }

    public override async getWeather(weatherLocation: WeatherLocation, { current, minutely, warnings }: { warnings?: boolean; minutely?: boolean; current?: boolean } = {}) {
        const coords = weatherLocation.coord;
        const feelsLikeTemperatures = ApplicationSettings.getBoolean('feels_like_temperatures', FEELS_LIKE_TEMPERATURE);
        const result = await OWMProvider.fetchOneCall(coords);
        const forecast = result.content;
        const forecast_days = ApplicationSettings.getNumber('forecast_nb_days', NB_DAYS_FORECAST);
        const forecast_hours = ApplicationSettings.getNumber('forecast_nb_hours', NB_HOURS_FORECAST);
        // const forecast_minutely = ApplicationSettings.getNumber('forecast_nb_minutes', NB_MINUTES_FORECAST);
        // console.log('test', JSON.stringify(result.daily));
        const weatherData: WeatherData = {
            time: Date.now(), // we use phone local current time as reference
            // time: result.time,
            currently: weatherDataIconColors(
                Object.assign(blank<Currently>(), {
                    time: forecast.current.dt * 1000,
                    temperature: feelsLikeTemperatures ? forecast.current.feels_like : forecast.current.temp,
                    apparentTemperature: forecast.current.feels_like,
                    usingFeelsLike: feelsLikeTemperatures,
                    sealevelPressure: forecast.current.pressure,
                    relativeHumidity: forecast.current.humidity,
                    dewpoint: forecast.current.dew_point,
                    cloudCover: forecast.current.clouds,
                    windSpeed: forecast.current.wind_speed * 3.6,
                    windGust: forecast.current.wind_gust * 3.6,
                    windBearing: forecast.current.wind_deg,
                    uvIndex: forecast.current.uvi,
                    isDay: forecast.current.dt < forecast.current.sunset && forecast.current.dt > forecast.current.sunrise,
                    // sunriseTime: forecast.current.sunrise * 1000,
                    // sunsetTime: forecast.current.sunset * 1000,
                    iconId: forecast.current.weather[0]?.id,
                    description: titlecase(forecast.current.weather[0]?.description)
                }),
                WeatherDataType.CURRENT,
                coords
            ),
            daily: {
                data: forecast.daily.slice(0, forecast_days).map((data) => {
                    const day = blank<DailyData>();
                    day.time = getStartOfDay(data.dt * 1000, weatherLocation.timezone).valueOf();
                    day.isDay = true;
                    day.iconId = data.weather[0]?.id;
                    day.description = titlecase(data.weather[0]?.description);
                    day.windSpeed = Math.round(data.wind_speed * 3.6);
                    day.windGust = Math.round(data.wind_gust * 3.6);
                    day.temperatureMin = data.temp.min;
                    day.temperatureMax = data.temp.max;
                    day.temperatureNight = data.temp.night;
                    day.apparentTemperature = data.feels_like.day;

                    day.precipProbability = Math.round(data.pop * 100);
                    day.cloudCover = data.clouds;
                    day.windBearing = data.wind_deg;
                    day.relativeHumidity = data.humidity;
                    day.sealevelPressure = data.pressure;
                    day.dewpoint = data.dew_point;
                    // day.sunriseTime = data.sunrise * 1000;
                    // day.sunsetTime = data.sunset * 1000;
                    day.precipAccumulation = data.snow ? data.snow : data.rain ? data.rain : 0;
                    day.uvIndex = data.uvi;

                    weatherDataIconColors(day, WeatherDataType.DAILY, coords, data.rain, data.snow);
                    // day.hourly = [];
                    return day;
                })
            },
            minutely: {
                data:
                    forecast.minutely
                        ?.map((minute) => ({
                            intensity: minute.precipitation >= 1.5 ? 3 : minute.precipitation >= 0.7 ? 2 : minute.precipitation > 0 ? 1 : 0,
                            time: minute.dt * 1000
                        }))
                        .filter((_, index) => index % 5 === 0) || []
            },
            hourly: undefined,
            alerts: warnings !== false ? await this.getAlerts(weatherLocation, { warnings }, forecast) : []
        };
        if (forecast.hourly) {
            const hourlyLastIndex = Math.min(forecast.hourly.length, forecast_hours) - 1;
            weatherData.hourly = forecast.hourly.slice(0, hourlyLastIndex + 1).map((data, index) => {
                const hasNext = index < hourlyLastIndex;
                const hour = blank<Hourly>();
                hour.time = data.dt * 1000;
                const icon = data.weather[0]?.icon;
                hour.isDay = icon.endsWith('d');
                hour.iconId = data.weather[0]?.id;
                hour.description = titlecase(data.weather[0]?.description);
                hour.windSpeed = Math.round(data.wind_speed * 3.6); // max value
                hour.windGust = Math.round(data.wind_gust * 3.6);
                hour.temperature = feelsLikeTemperatures ? data.feels_like : data.temp;
                hour.apparentTemperature = data.feels_like;
                hour.usingFeelsLike = feelsLikeTemperatures;
                hour.uvIndex = data.uvi;

                hour.windBearing = data.wind_deg;
                const nextData = hasNext ? forecast.hourly[index + 1] : undefined;
                if (hasNext && nextData) {
                    hour.snowfall = nextData.snow?.['1h'] || 0;
                    hour.rain = nextData.rain?.['1h'] || 0;
                    hour.precipAccumulation = hour.snowfall + hour.rain;
                }
                // hour.precipAccumulation = data.snow ? data.snow['1h'] : data.rain ? data.rain['1h'] : 0;
                hour.precipProbability = Math.round(data.pop * 100);
                hour.cloudCover = data.clouds;
                hour.relativeHumidity = data.humidity;
                hour.sealevelPressure = data.pressure;
                hour.dewpoint = data.dew_point;
                weatherDataIconColors(hour, WeatherDataType.HOURLY, coords, hour.rain, hour.snowfall);

                return hour;
            });
        }

        return weatherData;
    }

    static readOwmApiKeySetting() {
        let key = ApplicationSettings.getString(API_KEY_SETTING);
        // DEV_LOG && console.log('readOwmApiKeySetting', key);
        if (!key || key?.length === 0) {
            ApplicationSettings.remove(API_KEY_SETTING);
            key = null;
        }
        return key?.trim();
    }

    public static async getCityName(pos: Coord) {
        const result = await OWMProvider.fetch<CityWeather>('2.5', 'weather', {
            lat: pos.lat,
            lon: pos.lon
        });
        return result;
    }

    static getUrl() {
        return 'https://openweathermap.org';
    }

    public static setApiKey(apiKey) {
        OWMProvider.owmApiKey = apiKey?.trim();
        if (OWMProvider.owmApiKey?.length) {
            ApplicationSettings.setString(API_KEY_SETTING, OWMProvider.owmApiKey);
        } else {
            ApplicationSettings.remove(API_KEY_SETTING);
        }
    }
    public static requiresApiKey() {
        return true;
    }

    public static hasApiKey() {
        return OWMProvider.owmApiKey && OWMProvider.owmApiKey.length && OWMProvider.owmApiKey !== OWM_DEFAULT_KEY;
    }

    public static getApiKey() {
        return OWMProvider.owmApiKey;
    }
}
prefs.on(`key:${API_KEY_SETTING}`, (event) => {
    OWMProvider.owmApiKey = OWMProvider.readOwmApiKeySetting();
});

interface OWMParams extends Partial<Coord> {
    id?: number; // cityId
    q?: string; // search query
}

/**
 * One Call alert mapping. * One Call gives `start`/`end` in seconds and no severity.
 */
export function buildOwmAlerts(alerts: OWMAlert[]): Alert[] {
    if (!alerts?.length) {
        return [];
    }
    return alerts.map((alert) => ({
        sender_name: alert.sender_name,
        event: alert.event,
        start: alert.start * 1000,
        end: alert.end * 1000,
        description: alert.description,
        tags: alert.tags,
        severity: AlertSeverity.UNKNOWN
    }));
}
