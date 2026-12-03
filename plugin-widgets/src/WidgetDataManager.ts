// app/services/widgets/shared/WidgetDataManager.ts
// Shared logic for fetching and formatting widget data (used by both Android and iOS)

import { ApplicationSettings, Color, path } from '@nativescript/core';
import { ALWAYS_SHOW_PRECIP_PROB, DATA_INTENSITY, NB_DAYS_FORECAST, SETTINGS_ALWAYS_SHOW_PRECIP_PROB, SETTINGS_DATA_INTENSITY, SETTINGS_WEATHER_LOCATION } from '~/helpers/constants';
import { clock_24, formatDate, formatTime, getStartOfDay, lc } from '~/helpers/locale';
import { WeatherLocation, prepareItems } from '~/services/api';
import { iconService, iconThemesFolder } from '~/services/icon';
import { CommonWeatherData, ProviderType, WeatherData } from '~/services/providers/weather';
import { getCachedWeather, getProviderForType, getWeather, getWeatherProvider } from '~/services/providers/weatherproviderfactory';
import { CommonData, WeatherProps, formatWeatherValue, weatherDataService } from '~/services/weatherData';
import { modernDataColor, windSpeedColor } from '~/utils/design/designStyle';
import { widgetChip } from './WidgetChips';
import { precipBars, precipTexts } from './WidgetPrecip';
import { splitValueUnit } from '~/utils/weather/valueUnit';
import { staleForecast } from './WidgetStale';
import { renderWidgetIcon } from './WidgetIcons';
import { ForecastData, WeatherWidgetData, WidgetChip, WidgetConfig } from './WidgetTypes';
import { getTimezoneOffset } from '~/utils/time/utcOffset';

interface WidgetWeatherSource {
    provider?: ProviderType;
    model?: string;
}

// what the app shows for a location: the widget own choice first, then the provider and model saved on the location
function widgetWeatherSource(config: WidgetWeatherSource, location: { provider?: ProviderType; omModel?: string } | null): WidgetWeatherSource {
    return { provider: config.provider ?? location?.provider, model: config.model ?? location?.omModel };
}

function widgetSourceKey(coord: { lat: number; lon: number }, source: WidgetWeatherSource) {
    return `${coord.lat}_${coord.lon}_${source.provider}_${source.model}`;
}

// providers can start the daily forecast before today: widgets start at today, like the app
function upcomingDays<T extends { time: number }>(days: T[], startOfDay: number): T[] {
    const firstIndex = days.findIndex((day) => day.time >= startOfDay);
    return firstIndex >= 0 ? days.slice(firstIndex) : [];
}

// hourly widget temperature curve: each value as a height between the lowest (0) and the highest (1)
function curvePositions(values: number[]) {
    const known = values.filter((value) => Number.isFinite(value));
    const min = Math.min(...known);
    const range = Math.max(...known) - min;
    return values.map((value) => (Number.isFinite(value) && range > 0 ? (value - min) / range : 0.5));
}

// daily widget range bars: each day min / max on the range of the whole period (0-1)
function rangePositions(lows: number[], highs: number[]) {
    const min = Math.min(...lows.filter((value) => Number.isFinite(value)));
    const range = Math.max(...highs.filter((value) => Number.isFinite(value))) - min;
    return lows.map((low, index) => (range > 0 ? { start: (low - min) / range, end: (highs[index] - min) / range } : { start: 0, end: 1 }));
}

export function isDefaultLocation(locationName: string) {
    return !locationName || locationName === 'current' || locationName === 'default';
}

export class WidgetDataManager {
    constructor() {}

    private resolveLocation(config: WidgetConfig): WeatherLocation {
        // Create location object
        let location: WeatherLocation = {
            name: config.locationName,
            timezone: config.timezone,
            timezoneOffset: config.timezoneOffset,
            coord: {
                lat: config.latitude,
                lon: config.longitude
            }
        };
        // Handle "current" location - use app's current selected location
        if (isDefaultLocation(config.locationName)) {
            location = JSON.parse(ApplicationSettings.getString(SETTINGS_WEATHER_LOCATION, DEFAULT_LOCATION || 'null'));
        }
        // widgets refresh while the app is closed: the stored offset is stale after a DST switch
        if (location?.timezone) {
            location.timezoneOffset = getTimezoneOffset(location.timezone);
        }
        return location;
    }

    // the location and the provider/model its weather comes from: the app ones for the current location
    private resolveSource(config: WidgetConfig) {
        const location = this.resolveLocation(config);
        return { location, ...widgetWeatherSource(config, location) };
    }

    /**
     * Widgets with the same key fetch the same weather
     */
    sourceKey(config: WidgetConfig) {
        const { location, ...source } = this.resolveSource(config);
        return widgetSourceKey(location?.coord ?? { lat: config.latitude, lon: config.longitude }, source);
    }

    /**
     * Fetch and format weather data for a widget
     */
    async getWidgetWeatherData(config: WidgetConfig): Promise<WeatherWidgetData> {
        // DEV_LOG && console.log('getWidgetWeatherData', JSON.stringify(config));
        const { location, provider, model } = this.resolveSource(config);

        // Fetch weather data using WeatherProvider.getWeather
        const weatherData = location ? await getWeather(location, { model }, provider) : null;

        // Format data for widget
        return this.formatWeatherDataForWidget(weatherData, location, config);
    }

    /**
     * Last cached weather of a widget for when a refresh failed: only while the app itself would still show it
     * (enough upcoming forecast), flagged stale with the time of the data
     */
    getStaleWidgetWeatherData(config: WidgetConfig): WeatherWidgetData | null {
        const { location, provider, model } = this.resolveSource(config);
        if (!location) {
            return null;
        }
        const providerId = (provider ? getProviderForType(provider) : getWeatherProvider()).id;
        const cached = getCachedWeather('main', providerId, location, { model }, 0);
        if (!cached) {
            return null;
        }
        const now = Date.now();
        const startOfDay = getStartOfDay(now, location.timezone ?? location.timezoneOffset ?? -new Date().getTimezoneOffset()).valueOf();
        const weatherData = staleForecast(cached, now, startOfDay, ApplicationSettings.getNumber('forecast_nb_days', NB_DAYS_FORECAST));
        if (!weatherData) {
            return null;
        }
        return { ...this.formatWeatherDataForWidget(weatherData, location, config), lastUpdate: cached.time, stale: true };
    }

    /**
     * Format weather data for widget consumption using formatWeatherValue
     */
    private formatWeatherDataForWidget(weatherData: WeatherData, location: WeatherLocation, config: WidgetConfig): WeatherWidgetData {
        if (!weatherData) {
            return;
        }
        // the saved current location can miss its timezone: fall back to the device one
        const startOfDay = getStartOfDay(Date.now(), location.timezone ?? location.timezoneOffset ?? -new Date().getTimezoneOffset()).valueOf();
        const upcoming = upcomingDays(weatherData.daily?.data ?? [], startOfDay);
        // Format current weather
        const formattedData: WeatherWidgetData = {
            temperature: formatWeatherValue(weatherData.currently, WeatherProps.temperature),
            temperatureHigh: upcoming[0] ? formatWeatherValue(upcoming[0], WeatherProps.temperatureMax) : '',
            temperatureLow: upcoming[0] ? formatWeatherValue(upcoming[0], WeatherProps.temperatureMin) : '',
            // the app current item: current weather mixed with the hour and the day data, like the app card
            chips: this.chips(prepareItems(location, weatherData)[0] ?? weatherData.currently, 'currently'),
            iconPath: this.getIconPath(weatherData.currently.iconId, weatherData.currently.isDay, config.iconSet),
            description: weatherData.currently?.description || '',
            locationName: location.name || '',
            date: this.formatDate(weatherData.currently?.time || Date.now()),
            hourlyData: [],
            dailyData: [],
            forecastData: [],
            lastUpdate: Date.now()
        };

        // Format hourly data (next 24 hours)
        if (weatherData.hourly?.length > 0) {
            const hours = weatherData.hourly.slice(0, 24);
            const curve = curvePositions(hours.map((hour) => hour.temperature));
            formattedData.hourlyData = hours.map((hour, index) => ({
                // short hour label like the app hourly card ("Now", "18" / "6PM")
                hour: index === 0 ? lc('now') : formatTime(hour.time, clock_24 ? 'HH' : 'hA'),
                curve: curve[index],
                ...this.precipitation(hour),
                wind: this.windChip(hour),
                time: this.formatTime(hour.time),
                temperature: formatWeatherValue(hour, WeatherProps.temperature),
                iconPath: this.getIconPath(hour.iconId, hour.isDay, config.iconSet),
                precipitation: formatWeatherValue(hour, WeatherProps.precipProbability),
                precipAccumulation: formatWeatherValue(hour, WeatherProps.precipAccumulation),
                windSpeed: formatWeatherValue(hour, WeatherProps.windSpeed)
            }));
        }

        // Format daily data (next 7 days)
        if (upcoming.length > 0) {
            const days = upcoming.slice(0, 7);
            const ranges = rangePositions(
                days.map((day) => day.temperatureMin),
                days.map((day) => day.temperatureMax)
            );
            formattedData.dailyData = days.map((day, index) => ({
                rangeStart: ranges[index].start,
                rangeEnd: ranges[index].end,
                precipChips: [this.chip(weatherDataService.getItemData(WeatherProps.precipAccumulation, day, 'daily'))].filter((chip) => !!chip),
                day: this.formatDayName(day.time),
                date: formatDate(day.time, 'DD/MM'),
                description: day.description || '',
                chips: this.chips(day, 'daily'),
                temperatureHigh: formatWeatherValue(day, WeatherProps.temperatureMax),
                temperatureLow: formatWeatherValue(day, WeatherProps.temperatureMin),
                iconPath: this.getIconPath(day.iconId, day.isDay, config.iconSet),
                precipAccumulation: formatWeatherValue(day, WeatherProps.precipAccumulation),
                precipitation: formatWeatherValue(day, WeatherProps.precipProbability)
            }));
        }

        // Format forecast data (combination of hourly and daily)
        const forecastData: ForecastData[] = [];

        // Add next 6 hours from hourly
        if (weatherData.hourly?.length) {
            weatherData.hourly.slice(0, 6).forEach((hour) => {
                forecastData.push({
                    dateTime: this.formatDateTime(hour.time),
                    temperature: formatWeatherValue(hour, WeatherProps.temperature),
                    iconPath: this.getIconPath(hour.iconId, hour.isDay, config.iconSet),
                    description: hour.description || '',
                    precipitation: formatWeatherValue(hour, WeatherProps.precipProbability),
                    precipAccumulation: formatWeatherValue(hour, WeatherProps.precipAccumulation)
                });
            });
        }

        // Add next 4 days from daily
        if (upcoming.length) {
            upcoming.slice(1, 5).forEach((day) => {
                forecastData.push({
                    dateTime: this.formatDateTime(day.time),
                    temperature: formatWeatherValue(day, WeatherProps.temperature),
                    iconPath: this.getIconPath(day.iconId, day.isDay, config.iconSet),
                    description: day.description || '',
                    precipAccumulation: formatWeatherValue(day, WeatherProps.precipAccumulation),
                    precipitation: formatWeatherValue(day, WeatherProps.precipProbability)
                });
            });
        }

        formattedData.forecastData = forecastData;
        // DEV_LOG && console.log('formatWeatherDataForWidget', JSON.stringify(forecastData));
        return formattedData;
    }

    // the shown weather data of an item as chips, like the app (data, order, thresholds and intensity settings)
    private chips(item: CommonWeatherData, type: 'currently' | 'daily'): WidgetChip[] {
        return weatherDataService
            .getIconsData({ item, type, filter: [WeatherProps.windBearing] })
            .map((data) => this.chip(data))
            .filter((chip) => !!chip);
    }

    // precipitation bars and texts like the app hourly item
    private precipitation(hour: CommonWeatherData) {
        const texts = precipTexts(hour.precipProbability, hour.precipAccumulation, ApplicationSettings.getBoolean(SETTINGS_ALWAYS_SHOW_PRECIP_PROB, ALWAYS_SHOW_PRECIP_PROB));
        return {
            precipBars: precipBars(hour),
            precipAmount: texts.amount ? splitValueUnit(formatWeatherValue(hour, WeatherProps.precipAccumulation)).amount : '',
            precipProbability: texts.probability ? formatWeatherValue(hour, WeatherProps.precipProbability) : ''
        };
    }

    // wind icon colored by the gust strength, like the app hourly icons
    private windChip(hour: CommonWeatherData) {
        const data = weatherDataService.getItemData(WeatherProps.windSpeed, hour, 'hourly');
        return data && this.chip({ ...data, iconColor: windSpeedColor(hour.windGust ?? hour.windSpeed, modernDataColor(WeatherProps.windSpeed)) });
    }

    private chip(data: CommonData) {
        if (!data || data.value === undefined || data.value === null) {
            return undefined;
        }
        const toHex = (value: string | Color) => (value instanceof Color ? value.hex : new Color(value).hex);
        const color = data.color ? toHex(data.color) : undefined;
        const iconColor = data.iconColor ? toHex(data.iconColor) : color || modernDataColor(data.key) || '#888780';
        const iconPath = renderWidgetIcon(data.icon, data.paint?.fontFamily, iconColor);
        return widgetChip({ ...data, color }, iconPath, ApplicationSettings.getBoolean(SETTINGS_DATA_INTENSITY, DATA_INTENSITY));
    }

    private getIconPath(iconId: number, isDay: boolean, iconSet: string): string {
        return iconService.getIconPath(iconId, isDay, false, iconSet || iconService.iconSet);
        // const iconSetFolderPath = path.join(iconThemesFolder, iconSet || iconService.iconSet);
        // return `${iconSetFolderPath}/images/${icon}.png`;
    }

    /**
     * Helper methods for formatting dates/times
     */
    private formatDate(timestamp: number): string {
        return formatDate(timestamp, 'll');
    }

    private formatTime(timestamp: number): string {
        return formatTime(timestamp, 'LT');
    }

    private formatDateTime(timestamp: number): string {
        return formatDate(timestamp, 'MMM D h');
    }

    private formatDayName(timestamp: number): string {
        return formatDate(timestamp, 'ddd');
    }
}
