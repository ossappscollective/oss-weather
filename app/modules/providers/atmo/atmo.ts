import { ApplicationSettings } from '@akylas/nativescript';
import { WeatherLocation, request } from '~/services/api';
import { AirQualityProvider, type AqiProviderInfo } from '~/services/providers/airqualityprovider';
import { prefs } from '~/services/preferences';
import dayjs from 'dayjs';
import { AirQualityData, CommonAirQualityData } from '~/services/providers/weather';
import { Pollutants, prepareAirQualityData } from '~/services/airQualityData';
import { aqiDataIconColors } from '~/helpers/formatter';
import { lc } from '@nativescript-community/l';

const KEY_MAPPING = {
    'pm2.5': Pollutants.PM25
};

export class AtmoProvider extends AirQualityProvider {
    static id = 'atmo';
    id = AtmoProvider.id;
    static apiKey = AtmoProvider.readApiKeySetting();

    // name = lc('provider_aqi.atmo');
    privacyPolicyUrl = `${AtmoProvider.getUrl()}/article/politique-de-confidentialite`;

    static getUrl() {
        return 'https://www.atmo-auvergnerhonealpes.fr';
    }

    getAqiInfo(): AqiProviderInfo {
        // at least the four the app's index needs; the API sends what the station network measures
        return { pollutants: [Pollutants.PM10, Pollutants.PM25, Pollutants.NO2, Pollutants.O3], coverage: 'regional', coverageNote: 'Auvergne-Rhone-Alpes, France' };
    }

    static readApiKeySetting() {
        let key = ApplicationSettings.getString('atmoApiKey', ATMO_DEFAULT_KEY);
        if (!key || key?.length === 0) {
            ApplicationSettings.remove('atmoApiKey');
            key = ATMO_DEFAULT_KEY;
        }
        return key?.trim();
    }
    private async fetch<T = any>(weatherLocation: WeatherLocation) {
        return request<T>({
            url: 'https://api.atmo-aura.fr/air2go/v3/point?with_list=true',
            method: 'GET',
            timeout: 30000,
            queryParams: {
                api_token: AtmoProvider.apiKey,
                x: weatherLocation.coord.lon,
                y: weatherLocation.coord.lat,
                datetime_echeance: dayjs().add(1, 'd').format('YYYY-MM-DDTHH:mm:ssZ[Z]') // Tomorrow because it gives access to D-1 and D+1
            },
            headers: {
                'Cache-Control': `max-age=${60 * 5}`
            }
        });
    }
    async getAirQuality(weatherLocation: WeatherLocation, options?: { model?: string; warnings?: boolean; minutely?: boolean; hourly?: boolean; current?: boolean; forceModel?: boolean }) {
        const result = await this.fetch(weatherLocation);

        const daily: { tempDatas: { [k: string]: { sum: number; count: number; unit: string; path: string } }; [k: string]: any }[] = [];
        let lastDay: { tempDatas: { [k: string]: { sum: number; count: number; unit: string; path: string } }; [k: string]: any };
        const polluants = result.content.polluants;
        if (polluants.length === 0 || !polluants[0].horaires) {
            return;
        }
        const keys = polluants.map((item) => item.polluant).filter((name) => !!name);
        const hourlyData = polluants[0].horaires.map((data, index) => {
            const date = dayjs(data.datetime_echeance);
            // aqi is computed by prepareAirQualityData
            const hour: CommonAirQualityData = { time: date.valueOf(), aqi: undefined };
            const currentDay = date.utc().startOf('d').valueOf();
            if (!lastDay || currentDay !== lastDay.time) {
                lastDay = {
                    time: currentDay,
                    tempDatas: {}
                };
                daily.push(lastDay);
            }
            for (let keyIndex = 0; keyIndex < keys.length; keyIndex++) {
                const key = keys[keyIndex];
                const value = polluants[keyIndex].horaires[index].concentration;
                const actualKey: string = KEY_MAPPING[key] || key;
                const path = 'pollutants';
                // if (actualKey === 'aqi') {
                //     hour.aqi = value;
                // } else

                hour.pollutants = hour.pollutants || {};
                hour.pollutants[actualKey] = { value, unit: 'μg/m³' };

                lastDay.tempDatas[actualKey] = lastDay.tempDatas[actualKey] || { sum: 0, count: 0, unit: 'μg/m³', path };
                lastDay.tempDatas[actualKey].sum += value;
                lastDay.tempDatas[actualKey].count += 1;
            }
            return prepareAirQualityData(hour, lastDay);
        });
        const lastDailyIndex = daily.findIndex((day) => day.tempDatas.aqi.count < 3);
        const airQuality: AirQualityData = {
            time: dayjs(result.content.datetime_echeance).valueOf(),
            daily: {
                data: daily.slice(0, lastDailyIndex >= 0 ? lastDailyIndex : daily.length).map((day) =>
                    prepareAirQualityData({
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
        DEV_LOG && console.log(JSON.stringify(airQuality.daily.data));
        airQuality.hourly = hourlyData;
        return airQuality;
    }
}

prefs.on('key:atmoApiKey', (event) => {
    AtmoProvider.apiKey = AtmoProvider.readApiKeySetting();
});
