<script lang="ts">
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
    import { ApplicationSettings, Color, Utils } from '@nativescript/core';
    import { onMount } from 'svelte';
    import CActionBar from '~/components/common/CActionBar.svelte';
    import WeatherComponent from '~/components/WeatherComponent.svelte';
    import { SETTINGS_WEATHER_LOCATION } from '~/helpers/constants';
    import { FavoriteLocation, favoriteIcon, favoriteIconColor, queryTimezone, toggleFavorite } from '~/helpers/favorites';
    import { l, lc } from '~/helpers/locale';
    import type { AirQualityData, WeatherData } from '~/services/providers/weather';
    import { WeatherLocation, getTimezone, networkService, prepareItems } from '~/services/api';
    import { getAqiProvider, getMarineProvider, getProviderType, getWeather, getWeatherProvider, getWeatherProviderKeys, onProviderChanged } from '~/services/providers/weatherproviderfactory';
    import { WeatherProps, mergeWeatherData, weatherDataService } from '~/services/weatherData';
    import { actionBarButtonHeight, colors } from '~/variables';

    const { colorBackground } = $derived($colors);

    let items = $state.raw([]);
    let loading = $state(false);
    let { weatherLocation, name }: { weatherLocation: WeatherLocation; name?: string } = $props();
    networkService.start(); // ensure it is started
    DEV_LOG && console.log('BottomSheetWeatherPage');

    async function updateView(weatherData) {
        if (weatherLocation && weatherData) {
            items = prepareItems(weatherLocation, weatherData, Date.now());
        }
    }

    async function refresh(location: WeatherLocation = weatherLocation) {
        if (loading) {
            return;
        }
        loading = true;
        try {
            if (weatherLocation.timezone) {
                Object.assign(weatherLocation, await queryTimezone(weatherLocation));
            }
            let applyNewWeatherDataTimeout;
            const usedWeatherData = weatherDataService.allWeatherData;
            const weatherRequest = Promise.all([
                getWeather(weatherLocation, { model: weatherLocation.omModel }, getProviderType()),
                !!weatherLocation.timezone ? Promise.resolve(undefined) : getTimezone(weatherLocation).catch((err) => console.error(err))
            ]).then(([newData, timezoneData]) => {
                // we update as soon as possible in case other requests are slow
                if (timezoneData) {
                    Object.assign(weatherLocation, timezoneData);
                    ApplicationSettings.setString(SETTINGS_WEATHER_LOCATION, JSON.stringify(weatherLocation));
                }
                if (newData) {
                    applyNewWeatherDataTimeout = setTimeout(() => updateView(newData), 100);
                }
                return newData;
            });
            const extraRequests: Promise<Partial<WeatherData> | AirQualityData>[] = [];
            if (usedWeatherData.indexOf(WeatherProps.aqi) !== -1) {
                extraRequests.push(getAqiProvider(weatherLocation.providerAqi).getAirQuality(weatherLocation));
            }
            if (weatherLocation.providerMarine) {
                extraRequests.push(getMarineProvider(weatherLocation.providerMarine).getMarineWeather(weatherLocation));
            }
            const [weatherData, others] = await Promise.all([weatherRequest, Promise.all(extraRequests)]);

            if (weatherData) {
                const dataToMerge = others.filter((added) => !!added);
                if (dataToMerge.length) {
                    if (applyNewWeatherDataTimeout) {
                        clearTimeout(applyNewWeatherDataTimeout);
                    }
                    dataToMerge.forEach((added) => mergeWeatherData(weatherData, added));
                    await updateView(weatherData);
                }
            }

            if (!name) {
                name = location.coord.lat.toFixed(2) + ',' + location.coord.lon.toFixed(2);
            }
        } catch (err) {
            android.widget.Toast.makeText(Utils.android.getApplicationContext(), err.toString(), android.widget.Toast.LENGTH_LONG);
            closeBottomSheet();
        } finally {
            loading = false;
        }
    }
    let provider = $state(getProviderType());

    onMount(() => {
        DEV_LOG && console.log('BottomSheet', 'onMount`');
        refresh(weatherLocation);
    });

    onProviderChanged((event) => {
        DEV_LOG && console.log('BottomSheet', 'onProviderChanged');
        provider = getProviderType();
        refresh();
    });

    function onSwipe(event: { direction: number }) {
        const providers = getWeatherProviderKeys();
        const currentProviderIndex = providers.indexOf(provider);
        let newIndex = currentProviderIndex + (event.direction === 1 ? -1 : 1);
        if (newIndex < 0) {
            newIndex += providers.length;
        }
        const newProvider = providers[newIndex % providers.length];
        ApplicationSettings.setString('provider', newProvider);
    }
    async function toggleItemFavorite(item: FavoriteLocation, confirmRemoval?: boolean) {
        weatherLocation = await toggleFavorite(item, confirmRemoval);
    }
</script>

<gesturerootview class="weatherpage" backgroundColor="transparent" height="100%" rows="auto,*">
    <CActionBar backgroundColor="transparent" disableBackButton={true} marginTop={0} title={name} onswipe={onSwipe}>
        {#snippet left()}<mdbutton class="actionBarButton"
            col={1}
            color={favoriteIconColor(weatherLocation)}
            rippleColor="#EFB644"
            text={favoriteIcon(weatherLocation)}
            variant="text"
            verticalAlignment="middle"
            visibility={weatherLocation ? 'visible' : 'collapse'}
            ontap={() => toggleItemFavorite(weatherLocation, true)} />{/snippet}
    </CActionBar>
    <label
        backgroundColor={new Color(colorBackground).setAlpha(100).hex}
        fontSize={10}
        horizontalAlignment="right"
        marginRight={12}
        row={0}
        text={lc('powered_by', l(`provider.${provider}`))}
        verticalAlignment="top" />
    <WeatherComponent {items} row={1} {weatherLocation} />
    <progress backgroundColor="transparent" busy={loading} indeterminate={true} row={1} verticalAlignment="top" />
</gesturerootview>
