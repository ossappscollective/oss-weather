import { ApplicationSettings } from '@nativescript/core';
import { TimezoneInput } from '~/utils/time/dayBounds';
import { FEELS_LIKE_TEMPERATURE, NB_DAYS_FORECAST, NB_HOURS_FORECAST, NB_MINUTES_FORECAST } from '~/helpers/constants';
import { WeatherDataType, aqiDataIconColors, weatherDataIconColors } from '~/helpers/formatter';
import { getStartOfDay, l, lc } from '~/helpers/locale';
import { Pollutants, prepareAirQualityData } from '~/services/airQualityData';
import { WeatherLocation, request } from '~/services/api';
import { WeatherProps, weatherDataService } from '~/services/weatherData';
import { AirQualityProvider, type AqiProviderInfo } from '~/services/providers/airqualityprovider';
import { convertWeatherCodeToIcon } from '~/services/providers/omIcons';
import { Forecast } from './openmeteo';
import { AirQualityCurrently, AirQualityData, CommonAirQualityData, Currently, DailyData, Hourly, MinutelyData, Tide, WeatherData } from '~/services/providers/weather';
import type { MarineWeatherProvider } from '~/services/providers/marineweatherprovider';
import { WeatherProvider } from '~/services/providers/weatherprovider';
import { startOfDay } from '~/utils/time/dayBounds';
import { blank } from '~/utils/blank';

// number of daily aggregates to keep from hourly counts: only the trailing days with too few hours
// are dropped (the first day is the rest of today, partial by design)
function keptDayCount(counts: number[], minCount: number) {
    let count = counts.length;
    while (count > 1 && counts[count - 1] < minCount) {
        count--;
    }
    return count;
}
// import { Coord, Dailyforecast, Forecast, MFCurrent, MFForecastResult, MFMinutely, MFWarnings, Probabilityforecast } from './meteofrance';

// const mfApiKey = getString('mfApiKey', MF_DEFAULT_KEY);

export const SETTINGS_OM_PREFERED_MODEL = 'open_meteo_prefered_model';
export const SETTINGS_OM_AUGMENT_WITH_BEST_MATCH = 'open_meteo_angment_best_match';
export const DEFAULT_OM_PREFERED_MODEL = 'best_match';

const KEY_MAPPING = {
    european_aqi: 'aqi',
    ozone: Pollutants.O3,
    sulphur_dioxide: Pollutants.SO2,
    nitrogen_dioxide: Pollutants.NO2,
    carbon_monoxide: Pollutants.CO,
    ammonia: Pollutants.NH3
};

export enum OpenMeteoModels {
    best_match = 'Best match',
    ecmwf_ifs = 'ECMWF IFS HRES 9km',
    ecmwf_ifs04 = 'ECMWF IFS 0.4°',
    ecmwf_ifs025 = 'ECMWF IFS 0.25°',
    ecmwf_aifs025 = 'ECMWF AIFS 0.25°',
    ecmwf_aifs025_single = 'ECMWF AIFS 0.25° Single',
    cma_grapes_global = 'CMA GRAPES Global',
    bom_access_global = 'BOM Access Global',
    metno_nordic = 'MET Norway Nordic',
    metno_seamless = 'MET Norway Nordic Seamless (with ECMWF)',
    gfs_seamless = 'NCEP GFS Seamless',
    gfs_global = 'NCEP GFS Global 0.11°/0.25°',
    gfs_hrrr = 'NCEP HRRR U.S. Conus',
    gfs_graphcast025 = 'GFS GraphCast',
    icon_seamless = 'DWD Icon Seamless',
    icon_global = 'DWD Icon Global',
    icon_eu = 'DWD Icon EU',
    icon_d2 = 'DWD Icon D2',
    gem_seamless = 'GEM Seamless',
    gem_global = 'GEM Global',
    gem_regional = 'GEM Regional',
    gem_hrdps_continental = 'GEM HRDPS Continental',
    gem_hrdps_west = 'GEM HRDPS West',
    meteofrance_seamless = 'MeteoFrance Seamless',
    meteofrance_arpege_world = 'MeteoFrance Arpege World',
    meteofrance_arpege_europe = 'MeteoFrance Arpege Europe',
    meteofrance_arome_france = ' MeteoFrance Arome France',
    meteofrance_arome_france_hd = 'MeteoFrance Arome France HD',
    ukmo_seamless = 'UK Met Office Seamless',
    ukmo_global_deterministic_10km = 'UK Met Office Global 10km',
    ukmo_uk_deterministic_2km = 'UK Met Office UK 2km',
    ncep_nbm_conus = 'NCEP NBM U.S. Conus',
    ncep_nam_conus = 'NCEP NAM U.S. Conus',
    jma_seamless = 'JMA Seamless',
    jma_msm = 'JMA MSM',
    jma_gsm = 'JMA GSM',
    knmi_seamless = 'KNMI Seamless (with ECMWF)',
    knmi_harmonie_arome_europe = 'KNMI Harmonie Arome Europe',
    knmi_harmonie_arome_netherlands = 'KNMI Harmonie Arome Netherlands',
    dmi_seamless = 'DMI Seamless (with ECMWF)',
    dmi_harmonie_arome_europe = 'DMI Harmonie Arome Europe',
    meteoswiss_icon_seamless = 'MeteoSwiss ICON Seamless',
    meteoswiss_icon_ch1 = 'MeteoSwiss ICON CH1',
    meteoswiss_icon_ch2 = 'MeteoSwiss ICON CH2',
    italia_meteo_arpae_icon_2i = 'ItaliaMeteo ARPAE ICON 2I',
    kma_seamless = 'KMA Seamless',
    kma_ldps = 'KMA LDPS',
    kma_gdps = 'KMA GDPS'
}

export const API_KEY_VALUES = {
    forecast: ({ current, currentData, feelsLikeTemperatures, minutely }: { currentData: WeatherProps[]; feelsLikeTemperatures: boolean; current: boolean; minutely: boolean }) => ({
        hourly:
            'precipitation_probability,precipitation,rain,showers,snow_depth,snowfall,weather_code,is_day,uv_index' +
            (currentData.includes(WeatherProps.windSpeed) ? ',windspeed_10m,winddirection_10m' : '') +
            (currentData.includes(WeatherProps.windGust) ? ',windgusts_10m' : '') +
            (currentData.includes(WeatherProps.cloudCover) ? ',cloudcover' : '') +
            (currentData.includes(WeatherProps.snowDepth) ? ',snow_depth' : '') +
            (currentData.includes(WeatherProps.dewpoint) ? ',dew_point_2m' : '') +
            (currentData.includes(WeatherProps.iso) ? ',freezinglevel_height' : '') +
            (currentData.includes(WeatherProps.sealevelPressure) ? ',pressure_msl' : '') +
            (currentData.includes(WeatherProps.relativeHumidity) ? ',relative_humidity_2m' : '') +
            (currentData.includes(WeatherProps.apparentTemperature) && !feelsLikeTemperatures
                ? ',apparent_temperature,temperature_2m'
                : feelsLikeTemperatures
                  ? ',apparent_temperature'
                  : ',temperature_2m'),
        current:
            current !== false
                ? 'weather_code,is_day' +
                  (currentData.includes(WeatherProps.apparentTemperature) && !feelsLikeTemperatures
                      ? ',apparent_temperature,temperature_2m'
                      : feelsLikeTemperatures
                        ? ',apparent_temperature'
                        : ',temperature_2m') +
                  (currentData.includes(WeatherProps.windSpeed) ? ',windspeed_10m,winddirection_10m' : '') +
                  (currentData.includes(WeatherProps.windGust) ? ',windgusts_10m' : '') +
                  (currentData.includes(WeatherProps.cloudCover) ? ',cloudcover' : '') +
                  (currentData.includes(WeatherProps.sealevelPressure) ? ',pressure_msl' : '') +
                  (currentData.includes(WeatherProps.relativeHumidity) ? ',relative_humidity_2m' : '')
                : undefined,
        minutely_15: minutely !== false ? 'precipitation' : undefined,
        past_days: 1,
        daily:
            'weather_code,uv_index_max,precipitation_sum,precipitation_probability_max,rain_sum,snowfall_sum,showers_sum' +
            (currentData.includes(WeatherProps.apparentTemperature) && !feelsLikeTemperatures
                ? ',apparent_temperature_max,apparent_temperature_min,temperature_2m_max,temperature_2m_min'
                : feelsLikeTemperatures
                  ? ',apparent_temperature_max,apparent_temperature_min'
                  : ',temperature_2m_max,temperature_2m_min') +
            (currentData.includes(WeatherProps.windSpeed) ? ',windspeed_10m_max,winddirection_10m_dominant' : '') +
            (currentData.includes(WeatherProps.relativeHumidity) ? ',relative_humidity_2m_mean' : '') +
            (currentData.includes(WeatherProps.windGust) ? ',windgusts_10m_max' : '')
    }),
    marine: () => ({
        hourly: 'wave_height,swell_wave_height,sea_surface_temperature,sea_level_height_msl'
    }),
    'air-quality': ({ current }) => ({
        hourly: 'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen',
        current: current !== false ? 'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone' : undefined
        // daily: 'european_aqi'
    })
};
export const API_MAX_VALUES = {
    forecast: {
        forecast_days: 16,
        forecast_hours: 384
    },
    'air-quality': {
        forecast_days: 7,
        forecast_hours: 168
    },
    marine: {
        forecast_days: 16,
        forecast_hours: 384
    }
};

// the models are stored by their key (`best_match`), the enum values are their titles
export type OpenMeteoModel = keyof typeof OpenMeteoModels;
export function isOpenMeteoModel(key: string): key is OpenMeteoModel {
    return key in OpenMeteoModels;
}

export function getOMPreferredModel(): OpenMeteoModel {
    const stored = ApplicationSettings.getString(SETTINGS_OM_PREFERED_MODEL, DEFAULT_OM_PREFERED_MODEL);
    return isOpenMeteoModel(stored) ? stored : 'best_match';
}

export class OMProvider extends WeatherProvider implements AirQualityProvider, MarineWeatherProvider {
    static id = 'openmeteo';
    id = OMProvider.id;
    getModels() {
        return OpenMeteoModels;
    }

    getModelName(key) {
        return OpenMeteoModels[key];
    }

    getAqiInfo(): AqiProviderInfo {
        return { pollutants: [Pollutants.PM10, Pollutants.PM25, Pollutants.CO, Pollutants.NO2, Pollutants.SO2, Pollutants.O3], pollens: true, coverage: 'global' };
    }

    override getDefaultModel() {
        return getOMPreferredModel();
    }

    static getUrl() {
        return 'https://open-meteo.com';
    }
    static getLicense() {
        return 'CC BY 4.0';
    }
    public static getSettings() {
        return [
            {
                key: SETTINGS_OM_PREFERED_MODEL,
                id: 'setting',
                valueType: 'string',
                description: () => OpenMeteoModels[getOMPreferredModel()],
                title: lc('open_meteo_prefered_model'),
                currentValue: getOMPreferredModel,
                values: Object.keys(OpenMeteoModels).map((model) => ({ value: model, title: OpenMeteoModels[model] }))
            },
            {
                type: 'switch',
                id: SETTINGS_OM_AUGMENT_WITH_BEST_MATCH,
                title: lc('open_meteo_augment_model'),
                description: lc('open_meteo_augment_model_desc'),
                value: ApplicationSettings.getBoolean(SETTINGS_OM_AUGMENT_WITH_BEST_MATCH, true)
            }
        ];
    }

    static getWeatherCodeDescription(weatherCode: number) {
        switch (weatherCode) {
            case 0:
                return l('clear');
            case 1:
                return l('mostly_clear');
            case 2:
                return l('partly_cloudy');
            case 3:
                return l('cloudy');
            case 45:
                return l('fog');
            case 48:
                return l('freezing_fog');
            case 51:
                return l('light_drizzle');
            case 53:
                return l('drizzle');
            case 55:
                return l('heavy_drizzle');
            case 56:
                return l('light_freezing_drizzle');
            case 57:
                return l('freezing_drizzle');
            case 61:
                return l('light_rain');
            case 63:
                return l('rain');
            case 65:
                return l('heavy_rain');
            case 66:
                return l('light_freezing_rain');
            case 67:
                return l('freezing_rain');
            case 71:
                return l('light_snow');
            case 73:
                return l('snow');
            case 75:
                return l('heavy_snow');
            case 77:
                return l('snow_grains');
            case 80:
                return l('light_rain_shower');
            case 81:
                return l('rain_shower');
            case 82:
                return l('heavy_rain_shower');
            case 85:
                return l('snow_shower');
            case 86:
                return l('heavy_snow_shower');
            case 95:
                return l('thunderstorm');
            case 96:
                return l('hailstorm');
            case 99:
                return l('heavy_hailstorm');
        }
    }

    // https://api.open-meteo.com/v1/forecast?latitude=45.18&longitude=5.71&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,rain,showers,snowfall,snow_depth,weathercode,cloudcover,cloudcover_low,cloudcover_mid,cloudcover_high,windspeed_10m,winddirection_10m,windgusts_10m,uv_index,uv_index_clear_sky&models=best_match&daily=weathercode,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,uv_index_max,uv_index_clear_sky_max,precipitation_sum,rain_sum,showers_sum,snowfall_sum,precipitation_hours,precipitation_probability_max,windspeed_10m_max,windgusts_10m_max,winddirection_10m_dominant&timeformat=unixtime&forecast_days=14&timezone=auto
    private async fetch<T = any>(
        apiName: string = 'forecast',
        queryParams: OMParams = {},
        { current, minutely, warnings, weatherProps }: { warnings?: boolean; minutely?: boolean; current?: boolean; weatherProps?: WeatherProps[] } = {},
        subdomain = 'api'
    ) {
        const feelsLikeTemperatures = ApplicationSettings.getBoolean('feels_like_temperatures', FEELS_LIKE_TEMPERATURE);
        const forecast_days = ApplicationSettings.getNumber('forecast_nb_days', NB_DAYS_FORECAST);
        const forecast_hours = ApplicationSettings.getNumber('forecast_nb_hours', NB_HOURS_FORECAST);
        const forecast_minutely_15 = Math.round(ApplicationSettings.getNumber('forecast_nb_minutes', NB_MINUTES_FORECAST) / 15);
        const currentData = weatherDataService.allWeatherData.concat(weatherProps || []);
        const apikeyValues = API_KEY_VALUES[apiName]({ feelsLikeTemperatures, current, minutely, currentData });
        return request<T>({
            url: `https://${subdomain}.open-meteo.com/v1/${apiName}`,
            method: 'GET',
            queryParams: {
                forecast_days: Math.min(API_MAX_VALUES[apiName].forecast_days, forecast_days),
                forecast_hours: Math.min(API_MAX_VALUES[apiName].forecast_hours, forecast_hours),
                forecast_minutely_15,
                ...apikeyValues,
                timeformat: 'unixtime',
                ...queryParams
            },
            headers: {
                'Cache-Control': `max-age=${60 * 5}`
            }
        });
    }

    private getDataArray(object: any, key: string, model: string = 'best_match') {
        if (model !== 'best_match') {
            return object[key + '_' + model] ?? object[key + '_best_match'] ?? object[key];
        } else {
            return object[key];
        }
    }
    private getDataArrayValue(object: any, key: string, model: string = 'best_match', index): number {
        if (model !== 'best_match') {
            return object[key + '_' + model]?.[index] ?? object[key + '_best_match']?.[index] ?? object[key]?.[index];
        } else {
            return object[key]?.[index];
        }
    }

    private getMixedDataArray(object: any, key: string, model: string = 'best_match') {
        const result = (object[key + '_best_match'] ?? object[key]).slice();
        const modelObj = object[key + '_' + model];
        if (modelObj) {
            for (let index = 0; index < Math.min(modelObj.length, result.length); index++) {
                const element = modelObj[index];
                if (element) {
                    result[index] = element;
                }
            }
        }
        return result;
    }

    public override async getWeather(
        weatherLocation: WeatherLocation,
        {
            current,
            forceModel = !ApplicationSettings.getBoolean(SETTINGS_OM_AUGMENT_WITH_BEST_MATCH, true),
            minutely,
            model = getOMPreferredModel(),
            warnings,
            weatherProps
        }: { warnings?: boolean; minutely?: boolean; current?: boolean; model?: string; forceModel?: boolean; weatherProps?: WeatherProps[] } = {}
    ) {
        const feelsLikeTemperatures = ApplicationSettings.getBoolean('feels_like_temperatures', FEELS_LIKE_TEMPERATURE);
        const coords = weatherLocation.coord;
        let models = 'best_match';
        if (model !== 'best_match') {
            if (forceModel === true) {
                models = model;
            } else {
                models += ',' + model;
            }
        }
        const result = await this.fetch<Forecast>(
            'forecast',
            { latitude: coords.lat, longitude: coords.lon, timezone: weatherLocation.timezone, models },
            { current, warnings, minutely, weatherProps }
        );
        const forecast = result.content;
        // console.log('forecast', Object.keys(forecast));
        // console.log('rain', JSON.stringify(rain));
        // console.log('current', JSON.stringify(current));
        // console.log('warnings', JSON.stringify(warnings));
        const hourly = forecast.hourly;
        // console.log('hourly', JSON.stringify(hourly));
        const hourly_weathercodes = this.getMixedDataArray(hourly, 'weather_code', model);
        const hourly_times = hourly.time.filter((_, index) => hourly_weathercodes[index] !== null);
        const hourlyData = hourly_times.map((time, index) => {
            const hour = blank<Hourly>();
            hour.time = time * 1000;
            const code = hourly_weathercodes[index];
            hour.isDay = !!this.getDataArrayValue(hourly, 'is_day', model, index);
            hour.iconId = convertWeatherCodeToIcon(code);
            hour.description = OMProvider.getWeatherCodeDescription(code);
            const apparentTemperature = this.getDataArrayValue(hourly, 'apparent_temperature', model, index);
            if (apparentTemperature !== undefined) {
                hour.apparentTemperature = apparentTemperature;
            }
            hour.temperature = this.getDataArrayValue(hourly, feelsLikeTemperatures ? 'apparent_temperature' : 'temperature_2m', model, index);
            hour.uvIndex = this.getDataArrayValue(hourly, 'uv_index', model, index);

            hour.usingFeelsLike = feelsLikeTemperatures;
            const windBearing = this.getDataArrayValue(hourly, 'winddirection_10m', model, index);
            if (windBearing !== undefined) {
                hour.windBearing = windBearing;
            }
            const precipitation_probability = this.getDataArrayValue(hourly, 'precipitation_probability', model, index);
            hour.precipProbability = precipitation_probability ?? -1;

            const snowfall = this.getDataArrayValue(hourly, 'snowfall', model, index);
            if (snowfall !== undefined) {
                //we want it in mm
                hour.snowfall = snowfall * 10;
            }
            const rain = this.getDataArrayValue(hourly, 'rain', model, index);
            const showers = this.getDataArrayValue(hourly, 'showers', model, index);
            if (rain !== undefined || snowfall !== undefined) {
                hour.rain = (rain ?? 0) + (showers ?? 0);
            }

            hour.precipAccumulation = hour.rain + hour.snowfall;
            // const precipitation = this.getDataArray(hourly, 'precipitation', model);
            // if (hasNext && precipitation) {
            //     hour.precipAccumulation = precipitation[index + 1] ?? 0;
            // }
            // }

            const cloudcover = this.getDataArrayValue(hourly, 'cloudcover', model, index);
            if (cloudcover !== undefined) {
                hour.cloudCover = cloudcover;
            }
            const windspeed_10m = this.getDataArrayValue(hourly, 'windspeed_10m', model, index);
            if (windspeed_10m !== undefined) {
                hour.windSpeed = windspeed_10m;
            }

            const windgusts_10m = this.getDataArrayValue(hourly, 'windgusts_10m', model, index);
            if (windgusts_10m !== undefined) {
                hour.windGust = windgusts_10m;
            }
            const snow_depth = this.getDataArrayValue(hourly, 'snow_depth', model, index);
            if (snow_depth !== undefined) {
                hour.snowDepth = snow_depth;
            }
            const freezinglevel_height = this.getDataArrayValue(hourly, 'freezinglevel_height', model, index);
            if (freezinglevel_height !== undefined) {
                hour.iso = freezinglevel_height;
            }
            const dew_point_2m = this.getDataArrayValue(hourly, 'dew_point_2m', model, index);
            if (dew_point_2m !== undefined) {
                hour.dewpoint = dew_point_2m;
            }
            const pressure_msl = this.getDataArrayValue(hourly, 'pressure_msl', model, index);
            if (pressure_msl !== undefined) {
                hour.sealevelPressure = pressure_msl;
            }
            const relative_humidity_2m = this.getDataArrayValue(hourly, 'relative_humidity_2m', model, index);
            if (relative_humidity_2m !== undefined) {
                hour.relativeHumidity = relative_humidity_2m;
            }
            // hour.pressure = data.pressure;
            // DEV_LOG && console.log('test', (hour.time), code, hour);
            return weatherDataIconColors(hour, WeatherDataType.HOURLY, weatherLocation.coord, hour.rain, hour.snowfall);
        });

        const minutely_15 = forecast.minutely_15;
        // minutely data starts at the start of the day!
        const minutelyPrecipitation = minutely_15 ? this.getDataArray(minutely_15, 'precipitation', model) : undefined;
        const minutelyData = minutelyPrecipitation
            ? minutely_15.time.map((time, index) => {
                  const hasNext = index < minutely_15.time.length;
                  // for now we only handle precipitation
                  //   if (hasNext) {
                  const precipitation = minutelyPrecipitation[index] || -1;
                  const minute: MinutelyData = { time: time * 1000, intensity: precipitation >= 1.5 ? 3 : precipitation >= 0.7 ? 2 : precipitation > 0 ? 1 : 0 };
                  //   }
                  return minute;
              })
            : undefined;
        const currentData = forecast.current;
        const daily = forecast.daily;
        const daily_weathercodes = this.getMixedDataArray(daily, 'weather_code', model);
        const dailyLastIndex = daily_weathercodes.findIndex((code) => code === null);
        const weatherData: WeatherData = {
            time: Date.now(), // we use phone local current time as reference
            // time: result.time,
            currently: currentData
                ? weatherDataIconColors(
                      Object.assign(blank<Currently>(), {
                          time: currentData.time * 1000,
                          temperature: feelsLikeTemperatures ? currentData.apparent_temperature : currentData.temperature_2m,
                          apparentTemperature: currentData.apparent_temperature,
                          usingFeelsLike: feelsLikeTemperatures,
                          windSpeed: currentData.windspeed_10m,
                          relativeHumidity: currentData.relative_humidity_2m,
                          sealevelPressure: currentData.pressure_msl,
                          cloudCover: currentData.cloudcover,
                          isDay: !!currentData.is_day,
                          windBearing: currentData.winddirection_10m,
                          iconId: convertWeatherCodeToIcon(currentData.weather_code),
                          description: OMProvider.getWeatherCodeDescription(currentData.weather_code)
                      }),
                      WeatherDataType.CURRENT,
                      coords
                  )
                : blank<Currently>(),
            daily: {
                data: daily.time.slice(0, dailyLastIndex).map((time, index) => {
                    const code = daily_weathercodes[index];
                    const day = Object.assign(blank<DailyData>(), {
                        time: time * 1000,
                        description: OMProvider.getWeatherCodeDescription(code),
                        isDay: true,
                        iconId: convertWeatherCodeToIcon(code),
                        apparentTemperatureMax: this.getDataArrayValue(daily, 'apparent_temperature_max', model, index),
                        apparentTemperatureMin: this.getDataArrayValue(daily, 'apparent_temperature_min', model, index),
                        temperatureMax: this.getDataArrayValue(daily, feelsLikeTemperatures ? 'apparent_temperature_max' : 'temperature_2m_max', model, index),
                        temperatureMin: this.getDataArrayValue(daily, feelsLikeTemperatures ? 'apparent_temperature_min' : 'temperature_2m_min', model, index),
                        usingFeelsLike: feelsLikeTemperatures,
                        relativeHumidity: this.getDataArrayValue(daily, 'relative_humidity_2m_mean', model, index),
                        uvIndex: Math.ceil(this.getDataArrayValue(daily, 'uv_index_max', model, index)),
                        windGust: Math.round(this.getDataArrayValue(daily, 'windgusts_10m_max', model, index)),
                        windSpeed: Math.round(this.getDataArrayValue(daily, 'windspeed_10m_max', model, index)),
                        windBearing: Math.round(this.getDataArrayValue(daily, 'winddirection_10m_dominant', model, index)),
                        precipProbability: this.getDataArrayValue(daily, 'precipitation_probability_max', model, index),
                        precipAccumulation: this.getDataArrayValue(daily, 'precipitation_sum', model, index)
                        // cloudCover: Math.round(daily.clou),
                        // sunriseTime: dailyForecast.sun.rise * 1000,
                        // sunsetTime: dailyForecast.sun.set * 1000
                    });
                    // if (precipProbability > 0) {
                    //     day.precipProbability = precipProbability;
                    // }
                    // const precipAccumulation = Math.max(precipitationTotal, dailyForecast.precipitation['24h']);
                    // if (precipAccumulation > 0) {
                    //     day.precipAccumulation = precipAccumulation;
                    // }
                    // if (rainSnowLimitTotal.count > 0) {
                    //     day.rainSnowLimit = Math.round(rainSnowLimitTotal.total / rainSnowLimitTotal.count);
                    // }
                    // if (isoTotal.count > 0) {
                    //     day.iso = Math.round(isoTotal.total / isoTotal.count);
                    // }
                    day.rain = (this.getDataArrayValue(daily, 'showers_sum', model, index) || 0) + (this.getDataArrayValue(daily, 'rain_sum', model, index) || 0);
                    day.snowfall = this.getDataArrayValue(daily, 'snowfall_sum', model, index) * 10;
                    day.precipAccumulation = day.rain + day.snowfall;
                    // const propRain = Math.round(probSnowPrecipitationTotal.total / (probSnowPrecipitationTotal.count || 1));
                    // const propSnow = Math.round(probSnowPrecipitationTotal.total / (probSnowPrecipitationTotal.count || 1));
                    weatherDataIconColors(day, WeatherDataType.DAILY, weatherLocation.coord, day.rain, day.snowfall);
                    return day;
                })
            },
            minutely: {
                data: minutelyData
            },
            hourly: hourlyData,
            alerts: []
        };
        // DEV_LOG && console.log('om getWeather', JSON.stringify(weatherData.currently));
        return weatherData;
    }

    async getAirQuality(weatherLocation: WeatherLocation, { current, minutely }: { minutely?: boolean; current?: boolean } = {}): Promise<AirQualityData> {
        const coords = weatherLocation.coord;
        const result = await this.fetch<Forecast>('air-quality', { latitude: coords.lat, longitude: coords.lon, timezone: weatherLocation.timezone }, { current, minutely }, 'air-quality-api');
        const hourly = result.content.hourly;
        const daily: { tempDatas: { [k: string]: { sum: number; count: number; unit: string; path: string } }; [k: string]: any }[] = [];
        let lastDay: { tempDatas: { [k: string]: { sum: number; count: number; unit: string; path: string } }; [k: string]: any };
        const units = result.content.hourly_units;
        const keys = new Set(Object.keys(units).filter((name) => !!name));
        keys.delete('time');
        keys.delete('interval');

        const hourlyData = hourly.time.map((time, index) => {
            // aqi is computed by prepareAirQualityData
            const hour: CommonAirQualityData = { time: time * 1000, aqi: undefined };
            const currentDay = getStartOfDay(hour.time + 60000, weatherLocation.timezone).valueOf();
            if (!lastDay || currentDay !== lastDay.time) {
                lastDay = {
                    time: currentDay,
                    tempDatas: {}
                };
                daily.push(lastDay);
            }

            keys.forEach((key) => {
                let value = this.getDataArray(hourly, key)[index];
                let actualKey: string = KEY_MAPPING[key] || key;
                let path;
                // if (actualKey === 'aqi') {
                //     hour.aqi = value;
                // } else
                let unit = units[key];
                if (actualKey.endsWith('_pollen')) {
                    actualKey = actualKey.slice(0, -7);
                    path = 'pollens';
                    hour.pollens = hour.pollens || {};
                    hour.pollens[actualKey] = { value, unit: units[key] };
                } else {
                    path = 'pollutants';
                    hour.pollutants = hour.pollutants || {};
                    if (key === 'carbon_monoxide') {
                        unit = 'mg/m³';
                        value /= 1000;
                    }
                    hour.pollutants[actualKey] = { value, unit };
                }

                lastDay.tempDatas[actualKey] = lastDay.tempDatas[actualKey] || { sum: 0, count: 0, unit, path };
                lastDay.tempDatas[actualKey].sum += value;
                lastDay.tempDatas[actualKey].count += 1;
            });
            return prepareAirQualityData(hour, lastDay);
        });

        const currentData = result.content.current;
        // const daily = result.daily;
        const dailyCount = keptDayCount(
            daily.map((day) => day.tempDatas.aqi?.count ?? 0),
            3
        );
        const airQuality: AirQualityData = {
            time: result.time,
            currently: currentData
                ? prepareAirQualityData(
                      Object.keys(currentData).reduce<AirQualityCurrently>((acc, key) => {
                          if (key && key !== 'time') {
                              const actualKey: string = KEY_MAPPING[key] || key;
                              acc.pollutants = acc.pollutants || {};
                              if (key === 'carbon_monoxide') {
                                  acc.pollutants[actualKey] = { value: currentData[key] / 1000, unit: units[key].slice(1) };
                              } else {
                                  acc.pollutants[actualKey] = { value: currentData[key], unit: units[key] };
                              }
                          }
                          return acc;
                      }, blank())
                  )
                : blank<AirQualityCurrently>(),
            daily: {
                data: daily.slice(0, dailyCount).map((day) =>
                    aqiDataIconColors({
                        time: day.time,
                        ...Object.keys(day.tempDatas).reduce<any>((acc, val) => {
                            const tempData = day.tempDatas[val];
                            let data = acc;
                            if (tempData.path) {
                                data = acc[tempData.path] = acc[tempData.path] || {};
                                data[val] = { value: Math.round(tempData.sum / tempData.count), unit: tempData.unit };
                            } else {
                                data[val] = Math.round(tempData.sum / tempData.count);
                            }
                            return acc;
                        }, {})
                    })
                )
            },
            hourly: hourlyData
        };
        return airQuality;
    }

    // https://open-meteo.com/en/docs/marine-weather-api
    async getMarineWeather(weatherLocation: WeatherLocation): Promise<Partial<WeatherData>> {
        const { lat, lon } = weatherLocation.coord;
        // the whole days of the forecast: the tides of a day are needed even when the hourly forecast is shorter
        const days = Math.min(API_MAX_VALUES.marine.forecast_days, ApplicationSettings.getNumber('forecast_nb_days', NB_DAYS_FORECAST));
        try {
            const result = await this.fetch<{ hourly: OpenMeteoMarineHourly }>('marine', { latitude: lat, longitude: lon, forecast_days: days, forecast_hours: days * 24 }, {}, 'marine-api');
            return openMeteoMarineData(result.content.hourly, weatherLocation.timezone);
        } catch (error) {
            console.error('openmeteo getMarineWeather error', error);
        }
    }

    // private isDay(time: number, lat: number, lon: number) {
    //     const times = getTimes(new Date(time), lat, lon);
    //     return time > times.sunrise.valueOf() && time < times.sunsetStart.valueOf();
    // }
}

interface OMParams {
    latitude?: number;
    longitude?: number;
    [k: string]: any;
}

// high and low tides of an hourly sea level, put between the samples with a parabola through the extremum and its neighbours
export function tideExtremes(times: number[], heights: number[]): Tide[] {
    const tides: Tide[] = [];
    for (let index = 1; index < heights.length - 1; index++) {
        const before = heights[index - 1];
        const at = heights[index];
        const after = heights[index + 1];
        if (![before, at, after].every(Number.isFinite)) {
            continue;
        }
        const isHigh = at > before && at >= after;
        const isLow = at < before && at <= after;
        if (!isHigh && !isLow) {
            continue;
        }
        const curvature = before - 2 * at + after;
        const offset = curvature === 0 ? 0 : (0.5 * (before - after)) / curvature;
        tides.push({
            time: Math.round(times[index] + (offset * (times[index + 1] - times[index - 1])) / 2),
            height: at - 0.25 * (before - after) * offset,
            type: isHigh ? 'high' : 'low'
        });
    }
    return tides;
}

interface OpenMeteoMarineHourly {
    time: number[];
    wave_height?: number[];
    swell_wave_height?: number[];
    sea_surface_temperature?: number[];
    sea_level_height_msl?: number[];
}

function average(values: number[]) {
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined;
}

// Open-Meteo marine hourly (time in seconds) as the marine data of the app: hourly, and per local day the sea
// temperature, waves and tides (from the sea level). undefined for a point without sea data, like an inland one
export function openMeteoMarineData(hourly: OpenMeteoMarineHourly, timezone?: TimezoneInput): Partial<WeatherData> | undefined {
    const keys = ['wave_height', 'swell_wave_height', 'sea_surface_temperature', 'sea_level_height_msl'];
    if (!keys.some((key) => hourly[key]?.some((value: number) => Number.isFinite(value)))) {
        return undefined;
    }
    const times = hourly.time.map((time) => time * 1000);
    const days = new Map<number, { waves: number[]; swells: number[]; temperatures: number[]; tides: Tide[] }>();
    const hourlyData = times.map((time, index) => {
        const entry = Object.assign(blank<Hourly>(), { time });
        const day = startOfDay(time, timezone).valueOf();
        if (!days.has(day)) {
            days.set(day, { waves: [], swells: [], temperatures: [], tides: [] });
        }
        const dayValues = days.get(day);
        const waveHeight = hourly.wave_height?.[index];
        const swellHeight = hourly.swell_wave_height?.[index];
        const seaTemperature = hourly.sea_surface_temperature?.[index];
        if (Number.isFinite(waveHeight)) {
            entry.waveHeight = waveHeight;
            dayValues.waves.push(waveHeight);
        }
        if (Number.isFinite(swellHeight)) {
            entry.swellHeight = swellHeight;
            dayValues.swells.push(swellHeight);
        }
        if (Number.isFinite(seaTemperature)) {
            entry.seaTemperature = seaTemperature;
            dayValues.temperatures.push(seaTemperature);
        }
        return entry;
    });
    tideExtremes(times, hourly.sea_level_height_msl ?? []).forEach((tide) => days.get(startOfDay(tide.time, timezone).valueOf())?.tides.push(tide));
    return {
        time: Date.now(),
        daily: {
            data: [...days.entries()].map(([time, { swells, tides, temperatures, waves }]) => {
                const day = Object.assign(blank<DailyData>(), { time });
                const seaTemperature = average(temperatures);
                const waveHeight = average(waves);
                const swellHeight = average(swells);
                if (seaTemperature !== undefined) {
                    day.seaTemperature = seaTemperature;
                }
                if (waveHeight > 0) {
                    day.waveHeight = waveHeight;
                    day.waveHeightMax = Math.max(...waves);
                }
                if (swellHeight > 0) {
                    day.swellHeight = swellHeight;
                }
                if (tides.length) {
                    day.tides = tides;
                }
                return day;
            })
        },
        hourly: hourlyData
    };
}
