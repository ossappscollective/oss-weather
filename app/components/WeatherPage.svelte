<script lang="ts">
    import { GPS } from '@nativescript-community/gps';
    import { isPermResultAuthorized, request } from '@nativescript-community/perms';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CollectionViewWithSwipeMenu } from '@nativescript-community/ui-collectionview-swipemenu';
    import DrawerElement from '@nativescript-community/ui-drawer/svelte';
    import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
    import { confirm, prompt } from '~/utils/ui/dialogs';
    import { showSnack } from '~/utils/ui/snack';
    import { VerticalPosition } from '@nativescript-community/ui-popover';
    import { PullToRefresh } from '@nativescript-community/ui-pulltorefresh';
    import { getUniversalLink, getUniversalLinkIntent, registerUniversalLinkCallback } from '@nativescript-community/universal-links/index';
    import { Application, ApplicationSettings, Color, ContentView, CoreTypes, EventData, Page, Screen } from '@nativescript/core';
    import { throttle } from '@nativescript/core/utils';
    import { alert, showError } from '@shared/utils/showError';
    import { refreshRequestedEvent } from '@shared/utils/window';
    import { globalObservable, navigate, showModal } from '@shared/utils/svelte/ui';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import WeatherComponent from '~/components/WeatherComponent.svelte';
    import CActionBar from '~/components/common/CActionBar.svelte';
    import {
        DATA_VERSION,
        NB_DAYS_FORECAST,
        SETTINGS_FEELS_LIKE_TEMPERATURES,
        SETTINGS_SHOW_CURRENT_DAY_DAILY,
        SETTINGS_SHOW_DAILY_IN_CURRENTLY,
        SETTINGS_SWIPE_ACTION_BAR_PROVIDER,
        SETTINGS_WEATHER_LOCATION,
        SHOW_CURRENT_DAY_DAILY,
        SWIPE_ACTION_BAR_PROVIDER
    } from '~/helpers/constants';
    import {
        EVENT_FAVORITE,
        FavoriteLocation,
        duplicateFavorite,
        favoriteIcon,
        favoriteIconColor,
        favorites,
        getFavoriteKey,
        isFavorite,
        queryTimezone,
        renameFavorite,
        saveFavorite,
        setFavoriteAqiProvider,
        setFavoriteMarineProvider,
        setFavoriteOMProviderModel,
        setFavoriteProvider,
        toggleFavorite
    } from '~/helpers/favorites';
    import { getLocationName } from '~/helpers/formatter';
    import { formatDate, formatTime, getEndOfDay, getStartOfDay, l, lc, onLanguageChanged, sl, slc } from '~/helpers/locale';
    import { onThemeChanged } from '~/helpers/theme';
    import { NetworkConnectionStateEvent, NetworkConnectionStateEventData, WeatherLocation, geocodeAddress, networkService, prepareItems } from '~/services/api';
    import { hasEnoughForecast } from '~/utils/weather/forecastCoverage';
    import { gadgetbridgeService } from '~/services/gadgetbridge';
    import { findLocationAction, getLocationActions } from '~/modules/registry';
    import { onIconPackChanged } from '~/services/icon';
    import { OpenMeteoModels, type OpenMeteoModel, getOMPreferredModel, isOpenMeteoModel } from '~/modules/providers/openmeteo/om';
    import type { AirQualityData, AqiProviderType, DailyData, Hourly, MarineProviderType, ProviderType, WeatherData } from '~/services/providers/weather';
    import {
        getAirQuality,
        getAqiProvider,
        getAqiProviderKeys,
        getAqiProviderType,
        getCachedWeather,
        getFullCachedWeather,
        getMarineProvider,
        getMarineProviderKeys,
        getMarineWeather,
        getProviderClass,
        getProviderType,
        getWeather,
        getWeatherProvider,
        getWeatherProviderKeys,
        onProviderChanged,
        providerRequiresApiKey
    } from '~/services/providers/weatherproviderfactory';
    import { WeatherProps, mergeWeatherData, onWeatherDataChanged, weatherDataService } from '~/services/weatherData';
    import { parseUrlQueryParameters } from '~/utils/http';
    import { hideLoading, openLink, selectValue, showLoading, showPopoverMenu, showToast, tryCatchFunction } from '~/utils/ui';
    import { accentFontWeight, actionBarHeight, colors, designStyle, fontScale, fonts, onFontScaleChanged, onSettingsChanged, windowInset } from '~/variables';
    import { groupPosition } from '~/utils/settings/settingsGroups';
    import { groupRowClass } from '~/utils/settings/groupClass';
    import IconButton from './common/IconButton.svelte';
    import { WeatherProvider } from '~/services/providers/weatherprovider';
    import { isLibreWXRSource } from '~/services/providers/librewxr';
    import { MaptilerProvider } from '~/services/providers/maptiler';
    import WeatherIcon from '~/components/WeatherIcon.svelte';

    // "+7 h" / "−6 h": time zone of a location compared to the selected one (offsets in hours)
    function timeDifferenceLabel(offsetHours: number, currentOffsetHours: number) {
        if (!Number.isFinite(offsetHours) || !Number.isFinite(currentOffsetHours) || offsetHours === currentOffsetHours) {
            return '';
        }
        const difference = offsetHours - currentOffsetHours;
        return `${difference > 0 ? '+' : '−'}${Math.abs(difference)} h`;
    }

    const gps: GPS = new GPS();
    const gpsAvailable = gps.hasGPS();
    import type { OptionType } from '~/components/common/OptionSelect.svelte';
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    const { colorBackground, colorError, colorOnSurface, colorOnSurfaceVariant, colorOutlineVariant, colorPrimary } = $derived($colors);
    const modern = $derived($designStyle === 'modern');

    let loading = $state(false);
    // the weather key of the last load that gave nothing: a new location or provider no longer matches it
    let failedWeatherKey = $state<string>();
    let apiKeyIssue = $state(false);
    let apiKeyInput = $state('');
    // replaced as a whole, never proxied: it is shared with the favorites and the pages we navigate to
    const initialLocation: FavoriteLocation = JSON.parse(ApplicationSettings.getString(SETTINGS_WEATHER_LOCATION, DEFAULT_LOCATION || 'null'));
    const initialProvider: ProviderType = initialLocation?.provider || getProviderType();
    const cachedWeatherData = getFullCachedWeather(initialProvider, initialLocation);
    let weatherLocation = $state.raw(initialLocation);
    let provider = $state(initialProvider);
    let weatherData = $state.raw<WeatherData>(cachedWeatherData);

    DEV_LOG && console.log('weatherData', !!cachedWeatherData);
    const data_version = ApplicationSettings.getNumber('data_version', -1);
    if (data_version !== DATA_VERSION) {
        ApplicationSettings.setNumber('data_version', DATA_VERSION);
        weatherData = null;
    }
    updateProvider();

    let items = $state.raw([]);
    // what weatherData belongs to: a failed fetch must not leave another provider or location on screen
    function getWeatherKey() {
        return `${provider}_${weatherLocation.coord.lat}_${weatherLocation.coord.lon}_${weatherLocation.omModel}`;
    }
    let displayedWeatherKey = initialLocation ? getWeatherKey() : undefined;
    const loadFailed = $derived(!!weatherLocation && failedWeatherKey === getWeatherKey());
    function showCachedWeather() {
        weatherData = getFullCachedWeather(provider, weatherLocation);
        items = weatherData ? prepareItems(weatherLocation, weatherData) : [];
        displayedWeatherKey = getWeatherKey();
    }

    // a cached forecast fetched long ago has no upcoming data left to show
    function hasEnoughData(data = weatherData, location = weatherLocation) {
        if (!data || !location) {
            return true;
        }
        const now = Date.now();
        return hasEnoughForecast(data, now, getStartOfDay(now, location.timezone).valueOf(), ApplicationSettings.getNumber('forecast_nb_days', NB_DAYS_FORECAST));
    }
    const enoughData = $derived(hasEnoughData(weatherData, weatherLocation));
    // at most once in a while: a failing fetch must not retry on every resume
    let lastAutoRefresh = 0;
    function refreshIfNotEnoughData() {
        if (weatherLocation && networkConnected && !loading && Date.now() - lastAutoRefresh > 30000 && !hasEnoughData()) {
            lastAutoRefresh = Date.now();
            refreshWeather();
        }
    }

    const desiredAccuracy = __ANDROID__ ? CoreTypes.Accuracy.high : kCLLocationAccuracyBestForNavigation;
    const timeout = 20000;
    const minimumUpdateTime = 1000; // Should update every 1 second according ;
    let pullRefresh: NativeViewElementNode<PullToRefresh>;
    let networkConnected = $state(networkService.connected);
    let page: NativeViewElementNode<Page>;
    // modern menus: provider values on the right (long ones stay under the title), colored provider
    // icons, groups separated by a line
    const MODERN_MENU_ICON_COLORS = { provider: '#378ADD', om_model: '#888780', provider_aqi: '#97C459', provider_marine: '#378ADD' };
    const MODERN_MENU_MAX_RIGHT_VALUE = 14;
    // short titles so that the value fits next to them
    const MODERN_MENU_SHORT_NAMES = { provider_marine: () => lc('marine_provider'), provider_aqi: () => lc('air_quality'), om_model: () => lc('model') };
    // modern: views first, then location settings, then the app settings
    const MODERN_MENU_ORDER = ['refresh', 'chart', 'compare', 'map', 'meteo_blue', 'provider_marine', 'metar_station', 'bra', 'select_map', 'gps_location', 'preferences'];
    function modernMenuOptions(options: any[], groupStartIds: string[]) {
        if (!modern) {
            return options;
        }
        const sorted = [...options].sort((first, second) => MODERN_MENU_ORDER.indexOf(first.id) - MODERN_MENU_ORDER.indexOf(second.id));
        return sorted.map((option) => {
            const valueOnRight = option.subtitle?.length <= MODERN_MENU_MAX_RIGHT_VALUE;
            return {
                ...option,
                name: MODERN_MENU_SHORT_NAMES[option.id]?.() ?? option.name,
                title: MODERN_MENU_SHORT_NAMES[option.id]?.() ?? option.title,
                rightValue: valueOnRight ? option.subtitle : undefined,
                subtitle: valueOnRight ? undefined : option.subtitle,
                iconColor: MODERN_MENU_ICON_COLORS[option.id] ?? option.iconColor,
                groupStart: groupStartIds.indexOf(option.id) !== -1
            };
        });
    }
    async function showOptions(event) {
        try {
            const options: OptionType[] = [
                {
                    icon: 'mdi-cogs',
                    id: 'preferences',
                    name: lc('preferences')
                },
                {
                    icon: 'mdi-map-plus',
                    id: 'select_map',
                    name: lc('select_location_map')
                },
                ...(gpsAvailable
                    ? [
                          {
                              icon: 'mdi-crosshairs-gps',
                              id: 'gps_location',
                              name: lc('gps_location')
                          }
                      ]
                    : [])
            ];
            if (weatherLocation) {
                options.push(
                    ...[
                        {
                            icon: 'mdi-refresh',
                            id: 'refresh',
                            name: lc('refresh')
                        },
                        {
                            icon: 'mdi-chart-bar',
                            id: 'compare',
                            name: lc('compare_models')
                        },
                        {
                            icon: 'mdi-chart-areaspline',
                            id: 'chart',
                            name: lc('chart')
                        },
                        {
                            icon: 'mdi-map',
                            id: 'map',
                            name: lc('map')
                        },
                        {
                            icon: 'mdi-waves',
                            id: 'provider_marine',
                            subtitle: lc('provider_marine.' + (weatherLocation?.providerMarine ?? 'none')),
                            name: lc('provider_marine.title')
                        }
                    ]
                );
                getLocationActions(weatherLocation).forEach((action) =>
                    options.push({
                        icon: action.icon,
                        id: action.id,
                        name: lc(action.nameKey),
                        iconColor: action.iconColor,
                        subtitle: action.subtitle?.(weatherLocation),
                        onLongPress: action.runLongPress && tryCatchFunction(action.runLongPress)
                    })
                );
            }
            await showPopoverMenu({
                options: modernMenuOptions(options, modern ? ['provider_marine', 'preferences'] : ['refresh', 'provider_marine']),
                anchor: event.object,
                vertPos: VerticalPosition.BELOW,
                props: {
                    width: (modern ? 270 : 220) * $fontScale,
                    maxHeight: Screen.mainScreen.heightDIPs - $actionBarHeight
                    // autoSizeListItem: true
                },

                onClose: async (item) => {
                    try {
                        if (item) {
                            switch (item.id) {
                                case 'preferences':
                                    const Settings = (await import('~/components/settings/Settings.svelte')).default;
                                    navigate({ page: Settings });
                                    break;
                                case 'map':
                                    await goToWeatherMap();
                                    break;
                                case 'compare':
                                    const CompareWeather = (await import('~/components/compare/CompareWeatherSingle.svelte')).default;
                                    navigate({ page: CompareWeather, props: { weatherLocation } });
                                    break;
                                case 'chart':
                                    const HourlyChart = (await import('~/components/HourlyChartPage.svelte')).default;
                                    navigate({ page: HourlyChart, props: { weatherLocation, weatherData } });
                                    break;
                                case 'refresh':
                                    await manualRefreshWeather();
                                    break;
                                case 'gps_location':
                                    await getLocationAndWeather();
                                    break;
                                case 'select_map':
                                    await selectLocationOnMap();
                                    break;
                                case 'provider_marine':
                                    await selectMarineProvider(weatherLocation);
                                    break;
                                default:
                                    await runLocationAction(item.id, weatherLocation);
                            }
                        }
                    } catch (error) {
                        showError(error);
                    } finally {
                        hideLoading();
                    }
                }
            });
        } catch (error) {
            showError(error);
        }
    }

    async function applyNewWeatherData(newData: WeatherData, requestKey: string) {
        // the provider or location changed while it was loading
        if (requestKey !== getWeatherKey()) {
            return;
        }
        weatherData = newData;
        displayedWeatherKey = requestKey;
        await updateView();
        if (WIDGETS) {
            const { isCurrentLocation: isCurrentLocationWidget, notifyWidgetsWeatherUpdated, notifyWidgetsWeatherUpdatedForLocation } = await import('plugin-widgets');
            // Notify widgets that weather data has been updated
            try {
                if (isCurrentLocationWidget(weatherLocation)) {
                    // This is the current/default location - update default widgets
                    await notifyWidgetsWeatherUpdated();
                } else {
                    // This is a specific location - update widgets for this location
                    await notifyWidgetsWeatherUpdatedForLocation(weatherLocation);
                }
            } catch (widgetError) {
                // Don't fail the whole refresh if widget update fails
                console.error('Failed to update widgets:', widgetError);
            }
        }
        // Broadcast weather data to Gadgetbridge if enabled (Android only)
        if (__ANDROID__) {
            gadgetbridgeService.broadcastWeather(weatherLocation, weatherData);
        }
    }

    async function refreshTimezone() {
        const timezoneData = await queryTimezone(weatherLocation);
        if (timezoneData.timezone !== weatherLocation.timezone || timezoneData.timezoneOffset !== weatherLocation.timezoneOffset) {
            Object.assign(weatherLocation, timezoneData);
            saveWeatherLocation();
            updateView();
        }
    }

    async function refreshWeather() {
        if (!weatherLocation) {
            showSnack({ message: l('no_location_set') });
            return;
        }
        if (weatherLocation.timezone) {
            await refreshTimezone();
        }
        const requestKey = getWeatherKey();
        if (requestKey !== displayedWeatherKey) {
            showCachedWeather();
        }
        apiKeyIssue = false;
        const providerClass = getProviderClass(provider);
        if (providerClass.requiresApiKey() && !providerClass.hasApiKey()) {
            showApiKeyForm(requestKey);
            return;
        }
        if (!networkConnected) {
            showSnack({ message: l('no_network') });
            return;
        }
        loading = true;
        failedWeatherKey = undefined;

        try {
            const usedWeatherData = weatherDataService.allWeatherData;
            if (!weatherLocation.timezone) {
                await refreshTimezone();
            }

            // weatherData = await getWeatherProvider(provider).getWeather(weatherLocation, { model: weatherLocation.omModel });
            let applyNewWeatherDataTimeout;
            const weatherRequest = getWeather(weatherLocation, { model: weatherLocation.omModel }, provider).then((data) => {
                // we update as soon as possible in case other requests are slow
                if (data) {
                    applyNewWeatherDataTimeout = setTimeout(() => applyNewWeatherData(data, requestKey), 100);
                }
                return data;
            });
            const extraRequests: Promise<Partial<WeatherData> | AirQualityData>[] = [];
            if (usedWeatherData.indexOf(WeatherProps.aqi) !== -1) {
                extraRequests.push(getAirQuality(weatherLocation.providerAqi, weatherLocation));
            }
            if (weatherLocation.providerMarine) {
                extraRequests.push(getMarineWeather(weatherLocation.providerMarine, weatherLocation));
            }
            const [newData, extraData] = await Promise.all([weatherRequest, Promise.all(extraRequests)]);
            if (!newData) {
                failedWeatherKey = requestKey;
            }
            if (newData) {
                const dataToMerge = extraData.filter((added) => !!added);
                if (dataToMerge.length) {
                    if (applyNewWeatherDataTimeout) {
                        clearTimeout(applyNewWeatherDataTimeout);
                    }
                    dataToMerge.forEach((added) => mergeWeatherData(newData, added));
                    await applyNewWeatherData(newData, requestKey);
                }
            }
            applyNewWeatherDataTimeout = 0;
            // if (weatherData) {
            //     await updateView();
            //     if (usedWeatherData.indexOf(WeatherProps.aqi) !== -1) {
            //         const aqiData = await getAqiProvider(weatherLocation.providerAqi).getAirQuality(weatherLocation);
            //         if (aqiData) {
            //             mergeWeatherData(weatherData, aqiData);
            //             await updateView();
            //         }
            //     }

            //     if (weatherLocation.providerMarine === 'meteoconsult') {
            //         try {
            //             await getMarineWeather(weatherLocation);
            //             await updateView();
            //         } catch (error) {
            //             DEV_LOG && console.error('marine weather fetch failed', error, error.stack);
            //         }
            //     }

            //     if (WIDGETS) {
            //         const { isCurrentLocation: isCurrentLocationWidget, notifyWidgetsWeatherUpdated, notifyWidgetsWeatherUpdatedForLocation } = await import('plugin-widgets');
            //         // Notify widgets that weather data has been updated
            //         try {
            //             if (isCurrentLocationWidget(weatherLocation)) {
            //                 // This is the current/default location - update default widgets
            //                 await notifyWidgetsWeatherUpdated();
            //             } else {
            //                 // This is a specific location - update widgets for this location
            //                 await notifyWidgetsWeatherUpdatedForLocation(weatherLocation);
            //             }
            //         } catch (widgetError) {
            //             // Don't fail the whole refresh if widget update fails
            //             console.error('Failed to update widgets:', widgetError);
            //         }
            //     }
            //     // Broadcast weather data to Gadgetbridge if enabled (Android only)
            //     if (__ANDROID__) {
            //         gadgetbridgeService.broadcastWeather(weatherLocation, weatherData);
            //     }
            // }
        } catch (err) {
            failedWeatherKey = requestKey;
            if ((err.statusCode === 401 || err.statusCode === 403) && providerRequiresApiKey(provider)) {
                showApiKeyForm(requestKey);
                showToast(lc('api_key_invalid', lc(`provider.${provider}`)));
            } else {
                showError(err, { reportError: err.statusCode === undefined, showAsSnack: PRODUCTION });
            }
        } finally {
            loading = false;
        }
    }

    async function updateView() {
        if (weatherLocation && weatherData) {
            items = prepareItems(weatherLocation, weatherData);
            // ApplicationSettings.setString('lastWeatherData', JSON.stringify(weatherData));
        }
    }

    function isCurrentLocation(location: WeatherLocation, currentLocation: WeatherLocation = weatherLocation) {
        return currentLocation && location.coord.lat === currentLocation.coord.lat && location.coord.lon === currentLocation.coord.lon;
    }

    async function saveLocation(result: WeatherLocation) {
        const cityChanged = !isCurrentLocation(result);
        if (cityChanged) {
            setWeatherLocation(result);
        }
        favoriteCollectionView?.nativeView?.refreshVisibleItems();
        drawer?.close();
        if (cityChanged) {
            return refreshWeather();
        }
    }

    async function searchCity(query?: string) {
        try {
            const SelectCity = (await import('~/components/SelectCity.svelte')).default;
            // TODO: for now we dont lazy load SelectCity
            // it would crash in production because imported toggleFavorite would be undefined ...
            const result: WeatherLocation = await showModal({ page: SelectCity, animated: true, fullscreen: true, props: { startQuery: query } });
            if (result) {
                saveLocation(result);
            }
        } catch (err) {
            showError(err);
        }
    }
    async function selectLocationOnMap() {
        try {
            const SelectPositionOnMap = (await import('~/components/SelectPositionOnMap.svelte')).default;
            // TODO: for now we dont lazy load SelectCity
            // it would crash in production because imported toggleFavorite would be undefined ...

            const location: {
                lat: number;
                lon: number;
            } = await showModal({
                page: SelectPositionOnMap,
                animated: true,
                fullscreen: true,
                props: {
                    focusPos: gps.getLastKnownLocation<LatLonKeys>() || weatherLocation?.coord
                }
            });
            if (location) {
                const result = await geocodeAddress(location);
                saveLocation(result);
            }
        } catch (err) {
            showError(err);
        }
    }
    async function getLocationAndWeather() {
        try {
            const result = await request('location');
            if (!isPermResultAuthorized(result)) {
                return alert(l('missing_location_perm'));
            }
            if (!gps.isEnabled()) {
                if (__IOS__) {
                    throw new Error(lc('gps_off'));
                } else {
                    const goToSettings = await confirm({
                        title: lc('gps_off'),
                        okButtonText: lc('settings'),
                        cancelButtonText: lc('close')
                    });
                    if (goToSettings) {
                        await gps.openGPSSettings();
                    }
                }
            }
            if (gps.isEnabled()) {
                loading = true;
                const location = await gps.getCurrentLocation<LatLonKeys>({ desiredAccuracy, minimumUpdateTime, timeout });
                if (location) {
                    const result = await geocodeAddress(location);
                    await saveLocation(result);
                }
            }
        } catch (error) {
            showError(error);
        } finally {
            loading = false;
        }
    }

    async function manualRefreshWeather() {
        const refreshLocationOnPull = ApplicationSettings.getBoolean('refresh_location_on_pull', false);
        if (gpsAvailable && refreshLocationOnPull) {
            return getLocationAndWeather();
        } else {
            return refreshWeather();
        }
    }
    async function onPullToRefresh() {
        if (pullRefresh) {
            pullRefresh.nativeView.refreshing = false;
        }

        return manualRefreshWeather();
    }

    function showApiKeyForm(requestKey: string) {
        failedWeatherKey = requestKey;
        apiKeyInput = getProviderClass(provider).getApiKey() ?? '';
        apiKeyIssue = true;
    }

    function saveApiKey() {
        getProviderClass(provider).setApiKey(apiKeyInput);
        refreshWeather();
    }

    async function askForMaptilerKey() {
        const result = await prompt({
            title: lc('provider.maptiler') + ': ' + lc('api_key_required'),
            message: MaptilerProvider.getApiKeyDescription(),
            okButtonText: lc('save'),
            cancelButtonText: lc('cancel'),
            textFieldProperties: { hint: lc('api_key') }
        });
        if (result.result && result.text?.length) {
            MaptilerProvider.setApiKey(result.text);
            return true;
        }
        return false;
    }
    function onOrientationChanged(event) {
        page.nativeElement.checkStatusBarVisibility();
    }

    const onAppUrl = tryCatchFunction(
        async (link: string, intent?) => {
            if (link.startsWith('geo')) {
                const latlong = link.split(':')[1].split(',').map(parseFloat);
                if (latlong[0] !== 0 || latlong[1] !== 0) {
                    const result = await geocodeAddress({ lat: latlong[0], lon: latlong[1] });
                    saveLocation(result);
                }
            } else if (link.startsWith('ossweather')) {
                const params = parseUrlQueryParameters(link);
                const result = await geocodeAddress({ lat: parseFloat(params.lat), lon: parseFloat(params.lon) });
                delete params.lat;
                delete params.lon;
                Object.keys(params).forEach((key) => {
                    if (!result[key]) {
                        result[key] = params[key];
                    }
                });
                saveLocation(result);
            } else if (link.startsWith('glance-action:/')) {
                const params = parseUrlQueryParameters(link);
                if (WIDGETS) {
                    if (params.appWidgetId !== undefined) {
                        const openSettings = intent?.getStringExtra('openSettings');
                        if (openSettings !== 'false') {
                            DEV_LOG && console.log('glance-action', params, intent, openSettings);
                            const { WidgetConfigManager } = await import('plugin-widgets/WidgetConfigManager');
                            const config = WidgetConfigManager.getConfig(params.appWidgetId);
                            if (config) {
                                const ConfigWidget = (await import('~/components/settings/ConfigWidget.svelte')).default;
                                navigate({
                                    page: ConfigWidget,
                                    props: {
                                        widgetClass: config.widgetKind,
                                        widgetId: params.appWidgetId,
                                        modalMode: false,
                                        isKindConfig: false
                                    }
                                });
                            }
                        }
                    }
                }
            } else {
                searchCity(link);
            }
        },
        undefined,
        hideLoading
    );
    onMount(async () => {
        if (__IOS__) {
            Application.on(Application.orientationChangedEvent, onOrientationChanged);
            Application.on(refreshRequestedEvent, manualRefreshWeather);
        }
        networkService.on(NetworkConnectionStateEvent, (event: NetworkConnectionStateEventData) => {
            try {
                if (networkConnected !== event.data.connected) {
                    networkConnected = event.data.connected;
                    if ((event.data.connected && !weatherData) || (weatherData && Date.now() - weatherData.time > 10 * 60 * 1000)) {
                        refreshWeather();
                    }
                } else {
                    updateView();
                }
            } catch (error) {
                showError(error);
            }
        });

        Application.on(Application.resumeEvent, refreshIfNotEnoughData);
        registerUniversalLinkCallback(onAppUrl);
        const current = getUniversalLink();
        if (current) {
            onAppUrl(current, getUniversalLinkIntent());
        } else if (weatherData) {
            items = prepareItems(weatherLocation, weatherData);
            refreshIfNotEnoughData();
        } else if (weatherLocation) {
            refreshWeather();
        }
    });
    onDestroy(() => {
        Application.off(Application.resumeEvent, refreshIfNotEnoughData);
        if (__IOS__) {
            Application.off(Application.orientationChangedEvent, onOrientationChanged);
            Application.off(refreshRequestedEvent, manualRefreshWeather);
        }
    });

    onLanguageChanged((lang) => {
        DEV_LOG && console.log('refresh triggered by lang change');
        try {
            refreshWeather();
        } catch (error) {
            showError(error);
        }
    });

    onWeatherDataChanged(updateView);
    onIconPackChanged(updateView);
    onSettingsChanged(SETTINGS_FEELS_LIKE_TEMPERATURES, refreshWeather);
    onSettingsChanged(SETTINGS_SHOW_CURRENT_DAY_DAILY, updateView);
    onSettingsChanged(SETTINGS_SHOW_DAILY_IN_CURRENTLY, updateView);
    onFontScaleChanged(() => {
        updateView();
        favoriteCollectionView.nativeView?.refreshVisibleItems();
    });

    async function showAlerts() {
        if (!weatherData.alerts) {
            return;
        }
        DEV_LOG && console.log('showAlerts', weatherData.alerts);
        try {
            const AlertView = (await import('~/components/common/AlertView.svelte')).default;
            await showBottomSheet({
                parent: page,
                view: AlertView,
                peekHeight: 400,
                // skipCollapsedState: isLandscape(),
                trackingScrollView: 'scrollView',
                props: {
                    alerts: weatherData.alerts,
                    timezone: weatherLocation.timezone
                }
            });
        } catch (err) {
            showError(err);
        }
    }
    onProviderChanged((event) => {
        try {
            const changed = updateProvider();
            DEV_LOG && console.log('provider changed', provider, changed);
            if (changed) {
                refreshWeather();
            }
        } catch (error) {
            showError(error);
        }
    });

    function getDailyPageProps(item: DailyData) {
        //we need to offset back the startOf/endOf to correctly get local utc values
        const startOfDay = getStartOfDay(item.time + 60000, item.timezone)
            .add(1, 'h')
            .valueOf();
        const endOfDay = getEndOfDay(item.time + 60000, item.timezone)
            .add(1, 'm')
            .valueOf();
        const hourly: Hourly[] = items[0].hourly;
        const startIndex = hourly.findIndex((entry) => entry.time >= startOfDay);
        let endIndex = hourly.findIndex((entry) => entry.time > endOfDay);
        // DEV_LOG &&
        //     console.log(
        //         'getDailyPageProps',
        //         item.time,
        //         item.timezoneOffset,
        //         dayjs(item.time),
        //         dayjs(startOfDay),
        //         dayjs(endOfDay),
        //         endIndex,
        //         hourly.map((d) => dayjs(d.time))
        //     );
        if (endIndex === -1) {
            endIndex = hourly.length;
        }
        return {
            getDailyPageProps,
            itemIndex: items.indexOf(item),
            items,
            item: { ...item, hourly: startIndex >= 0 && endIndex - startIndex >= 2 ? hourly.slice(startIndex, endIndex) : [] },
            location: weatherLocation,
            startTime: dayjs(item.time),
            weatherLocation,
            timezone: item.timezone
        };
    }

    const onTap = throttle(async function (event: DailyData) {
        try {
            let item: DailyData = event;
            const component = (await import('~/components/DailyPage.svelte')).default;
            const showDayDataInCurrent = ApplicationSettings.getBoolean(SETTINGS_SHOW_CURRENT_DAY_DAILY, SHOW_CURRENT_DAY_DAILY);
            if (showDayDataInCurrent && items.indexOf(item) === 0) {
                item = items[1];
            }
            navigate({
                page: component,
                props: getDailyPageProps(item)
            });
        } catch (err) {
            showError(err);
        }
    });

    let drawer: DrawerElement;
    let favoriteCollectionView = $state.raw<NativeViewElementNode<CollectionViewWithSwipeMenu>>();
    function toggleDrawer() {
        drawer?.toggle();
    }

    function updateProvider() {
        const oldProvider = provider;
        provider = weatherLocation?.provider || getProviderType();
        return provider !== oldProvider;
    }

    function saveWeatherLocation() {
        ApplicationSettings.setString(SETTINGS_WEATHER_LOCATION, JSON.stringify(weatherLocation));
    }
    function setWeatherLocation(location: FavoriteLocation, save = true) {
        // DEV_LOG && console.log('setWeatherLocation', JSON.stringify(location));
        weatherLocation = location;
        const changed = updateProvider();
        if (save) {
            saveWeatherLocation();
        }
        return changed;
    }
    globalObservable.on(EVENT_FAVORITE, (item: EventData & { data: FavoriteLocation; needsWeatherRefresh?: boolean }) => {
        if (weatherLocation && getFavoriteKey(item.data) === getFavoriteKey(weatherLocation)) {
            setWeatherLocation(item.data);
            if (item.needsWeatherRefresh !== false) {
                updateProvider();
                refreshWeather();
            }
        }
    });

    async function selectProvider(location: WeatherLocation) {
        const value = await selectValue<ProviderType>(
            getWeatherProviderKeys().map((key) => ({ data: key, title: lc('provider.' + key) })),
            location.provider || getProviderType(),
            { title: lc('provider.title') }
        );
        if (value) {
            setWeatherLocationProvider(value, location);
        }
    }
    async function selectOMProviderModel(location: WeatherLocation) {
        const value = await selectValue<OpenMeteoModel>(
            Object.keys(OpenMeteoModels)
                .filter(isOpenMeteoModel)
                .map((key) => ({ data: key, title: OpenMeteoModels[key] })),
            location.omModel || getOMPreferredModel(),
            { title: lc('open_meteo_model') }
        );
        if (value) {
            setWeatherLocationOMProviderModel(value, location);
        }
    }

    async function selectProviderAQI(location: WeatherLocation) {
        const value = await selectValue<AqiProviderType>(
            getAqiProviderKeys().map((key) => ({ data: key, title: lc('provider_aqi.' + key) })),
            location.providerAqi || getAqiProviderType(),
            { title: lc('provider_aqi.title') }
        );
        if (value) {
            setWeatherLocationAQIProvider(value, location);
        }
    }

    async function selectMarineProvider(location: WeatherLocation) {
        const marineProviders: { data: MarineProviderType; title: string }[] = [
            { data: null, title: lc('provider_marine.none') },
            ...getMarineProviderKeys().map((key) => ({ data: key, title: lc('provider_marine.' + key) }))
        ];
        const current: MarineProviderType = location.providerMarine ?? null;
        const value = await selectValue<MarineProviderType>(marineProviders, current, { title: lc('provider_marine.title') });
        if (value !== undefined) {
            setWeatherLocationMarineProvider(value, location);
        }
    }

    async function runLocationAction(id: string, location: WeatherLocation) {
        if (await findLocationAction(id)?.run(location)) {
            saveWeatherLocation();
            if (isFavorite(location)) {
                saveFavorite(location);
            } else if (isCurrentLocation(location)) {
                refreshWeather();
            }
        }
    }

    // function swipeMenuTranslationFunction(side, width, value, delta, progress) {
    //     const result = {
    //         mainContent: {
    //             translateX: side === 'right' ? -delta : delta
    //         },
    //         backDrop: {
    //             translateX: side === 'right' ? -delta : delta,
    //             opacity: progress * 0.1
    //         },
    //         deleteBtn: {
    //             backgroundColor: progress >= 0.6 ? colorError : colorSurface,
    //             color: progress >= 0.6 ? colorOnError : colorError
    //         }
    //     } as any;

    //     return result;
    // }
    let drawerOpened = false;
    function onDrawerStart() {
        drawerOpened = true;
    }

    function onDrawerClose() {
        drawerOpened = false;
        favoriteCollectionView.nativeElement?.closeCurrentMenu();
    }

    function setWeatherLocationProvider(provider: ProviderType, location: WeatherLocation = weatherLocation) {
        DEV_LOG && console.log('setWeatherLocationProvider', JSON.stringify(location), provider, isFavorite(location));
        location.provider = provider;
        saveWeatherLocation();
        if (isFavorite(location)) {
            setFavoriteProvider(location, provider);
        } else if (isCurrentLocation(location)) {
            updateProvider();
            refreshWeather();
        }
    }
    function setWeatherLocationOMProviderModel(model: OpenMeteoModel, location: WeatherLocation = weatherLocation) {
        DEV_LOG && console.log('setWeatherLocationOMProviderModel', JSON.stringify(location), provider, isFavorite(location));
        location.omModel = model;
        saveWeatherLocation();
        if (isFavorite(location)) {
            setFavoriteOMProviderModel(location, model);
        } else if (isCurrentLocation(location)) {
            updateProvider();
            refreshWeather();
        }
    }
    function setWeatherLocationAQIProvider(provider: AqiProviderType, location: WeatherLocation = weatherLocation) {
        location.providerAqi = provider;
        saveWeatherLocation();
        if (isFavorite(location)) {
            setFavoriteAqiProvider(location, provider);
        } else if (isCurrentLocation(location)) {
            saveWeatherLocation();
            refreshWeather();
        }
    }
    function setWeatherLocationMarineProvider(provider: MarineProviderType, location: WeatherLocation = weatherLocation) {
        location.providerMarine = provider;
        saveWeatherLocation();
        if (isFavorite(location)) {
            setFavoriteMarineProvider(location, provider);
        } else if (isCurrentLocation(location)) {
            refreshWeather();
        }
    }

    const onSwipe = (event: { direction: number }) => {
        const enabled = ApplicationSettings.getBoolean(SETTINGS_SWIPE_ACTION_BAR_PROVIDER, SWIPE_ACTION_BAR_PROVIDER);
        if (enabled && weatherLocation) {
            const providers = getWeatherProviderKeys();
            const currentProviderIndex = providers.indexOf(provider);
            const delta = event.direction === 1 ? -1 : 1;
            let nextProviderIndex = currentProviderIndex;
            let newProvider;
            let providerClass: ReturnType<typeof getProviderClass>;
            function updateNextProvider() {
                nextProviderIndex = nextProviderIndex + delta;
                if (nextProviderIndex < 0) {
                    nextProviderIndex += providers.length;
                }
                newProvider = providers[nextProviderIndex % providers.length];
                providerClass = getProviderClass(newProvider);
                DEV_LOG &&
                    console.log(
                        'updateNextProvider',
                        currentProviderIndex,
                        nextProviderIndex,
                        newProvider,
                        providerClass.id,
                        providerClass.requiresApiKey(),
                        typeof providerClass.hasApiKey(),
                        providerClass.hasApiKey()
                    );
            }
            updateNextProvider();
            while (nextProviderIndex !== currentProviderIndex && providerClass.requiresApiKey() && !providerClass.hasApiKey()) {
                updateNextProvider();
            }
            if (newProvider !== provider) {
                // dont "store" the new provider, only for current view
                provider = newProvider;
                refreshWeather();
            }
        }
    };

    function refreshFavoritesVisibleItems() {
        favoriteCollectionView?.nativeView?.refreshVisibleItems();
    }

    onThemeChanged(refreshFavoritesVisibleItems);

    // function getFavoriteHTML(item: FavoriteLocation) {
    //     const name = item.name || item.sys.name;
    //     let startIndex = 0;
    //     if (name === weatherLocation.sys.city) {
    //         startIndex++;
    //     }
    //     const title = item.name || item.sys.name;
    //     let data = formatAddress(item.sys, title ? startIndex : 0);
    //     const trueTitle = title || data.join(' ');
    //     data.shift();
    //     if (data.length > 2) {
    //         data = data.slice(data.length - 3);
    //     }

    //     const spans = [
    //         {
    //             text: trueTitle
    //         },
    //         {
    //             text: '\n' + data.filter((s) => !!s).join('\n'),
    //             fontSize: 14 * $fontScale,
    //             color: colorOnSurfaceVariant
    //         },
    //         {
    //             text: '\n' + `${item.coord.lat.toFixed(3)},${item.coord.lon.toFixed(3)}`,
    //             fontSize: 14 * $fontScale,
    //             color: colorOnSurfaceVariant
    //         }
    //     ];
    //     if (item.timezone) {
    //         spans.push(
    //             {
    //                 text: ' | ',
    //                 fontSize: 14 * $fontScale,
    //                 color: colorOnSurface
    //             },
    //             {
    //                 text: getLocalTime(undefined, item.timezoneOffset).format('LT'),
    //                 fontSize: 14 * $fontScale,
    //                 color: colorOnSurfaceVariant
    //             }
    //         );
    //     }
    //     // DEV_LOG && console.log('getFavoriteHTML', JSON.stringify(item));
    //     return createNativeAttributedString({
    //         spans
    //     });
    // }
    async function goToWeatherMap(props = { focusPos: weatherLocation ? weatherLocation.coord : undefined }) {
        if (!isLibreWXRSource() && !MaptilerProvider.hasApiKey()) {
            if (!(await askForMaptilerKey())) {
                return;
            }
        }

        const WeatherMapPage = (await import('~/components/WeatherMapPage.svelte')).default;
        navigate({ page: WeatherMapPage, props });
    }
    async function showFavMenu(favItem: FavoriteLocation, event) {
        try {
            const options: OptionType[] = [
                {
                    icon: 'mdi-rename',
                    id: 'rename',
                    name: lc('rename')
                },
                {
                    icon: 'mdi-cloud-circle',
                    id: 'provider',
                    name: lc('provider.title'),
                    subtitle: lc('provider.' + (favItem?.provider || getProviderType()))
                },
                {
                    icon: 'mdi-database',
                    id: 'om_model',
                    subtitle: OpenMeteoModels[favItem?.omModel || getOMPreferredModel()],
                    title: lc('open_meteo_model')
                },
                {
                    icon: 'mdi-leaf',
                    id: 'provider_aqi',
                    subtitle: lc('provider_aqi.' + (favItem?.providerAqi || getAqiProviderType())),
                    name: lc('provider_aqi.title')
                },
                {
                    icon: 'mdi-waves',
                    id: 'provider_marine',
                    subtitle: lc('provider_marine.' + (favItem?.providerMarine ?? 'none')),
                    name: lc('provider_marine.title')
                },
                {
                    icon: 'mdi-chart-bar',
                    id: 'compare',
                    name: lc('compare_models')
                },
                {
                    icon: 'mdi-chart-areaspline',
                    id: 'chart',
                    name: lc('chart')
                },
                {
                    icon: 'mdi-map',
                    id: 'map',
                    name: lc('map')
                },
                {
                    icon: 'mdi-trash-can',
                    id: 'delete',
                    color: colorError,
                    name: lc('remove')
                },
                {
                    icon: 'mdi-content-copy',
                    id: 'duplicate',
                    name: lc('duplicate')
                }
            ];
            options.splice(options.length - 2, 0, ...getLocationActions(favItem).map((action) => ({ icon: action.icon, id: action.id, name: lc(action.nameKey), iconColor: action.iconColor, subtitle: action.subtitle?.(favItem), onLongPress: action.runLongPress && tryCatchFunction(action.runLongPress) })));

            await showPopoverMenu({
                options: modernMenuOptions(options, ['provider', 'compare', options.some((option) => option.id === 'bra') ? 'bra' : 'delete']),
                anchor: event.object,
                vertPos: VerticalPosition.BELOW,
                props: {
                    width: (modern ? 270 : 220) * $fontScale,
                    maxHeight: Screen.mainScreen.heightDIPs - $actionBarHeight
                    // autoSizeListItem: true
                },
                onClose: async (item) => {
                    try {
                        if (item) {
                            let result;
                            switch (item.id) {
                                case 'delete':
                                    toggleFavorite(favItem);
                                    break;
                                case 'map':
                                    await goToWeatherMap({ focusPos: favItem.coord });
                                    break;
                                case 'compare':
                                    const CompareWeather = (await import('~/components/compare/CompareWeatherSingle.svelte')).default;
                                    navigate({ page: CompareWeather, props: { weatherLocation: favItem } });
                                    break;
                                case 'chart':
                                    const HourlyChart = (await import('~/components/HourlyChartPage.svelte')).default;
                                    navigate({ page: HourlyChart, props: { weatherLocation: favItem, weatherData } });
                                    break;
                                case 'provider':
                                    await selectProvider(favItem);
                                    break;
                                case 'provider_aqi':
                                    await selectProviderAQI(favItem);
                                    break;
                                case 'provider_marine':
                                    await selectMarineProvider(favItem);
                                    break;
                                case 'om_model':
                                    await selectOMProviderModel(favItem);
                                    break;
                                case 'duplicate':
                                    await duplicateFavorite(favItem);
                                    break;
                                case 'rename':
                                    result = await prompt({
                                        title: lc('rename'),
                                        defaultText: favItem.name,
                                        okButtonText: lc('save'),
                                        cancelButtonText: lc('cancel'),
                                        textFieldProperties: { helper: lc('rename_helper') }
                                    });
                                    if (result.result && result.text?.length) {
                                        await renameFavorite(favItem, result.text);
                                    }
                                    break;
                                default:
                                    await runLocationAction(item.id, favItem);
                            }
                        }
                    } catch (error) {
                        showError(error);
                    } finally {
                        hideLoading();
                    }
                }
            });
        } catch (error) {
            showError(error);
        }
    }
    function getFavoriteSubtitle(item: FavoriteLocation) {
        const data = [];
        if (item.sys.state) {
            data.push(item.sys.state);
        }
        if (item.sys.country) {
            data.push(item.sys.country);
        }
        return data.join(', ') + '\n' + `${item.coord.lat.toFixed(3)},${item.coord.lon.toFixed(3)}`;
    }
    // modern: the favorites are one card, the selected one highlighted
    function favoriteRowClass(item: FavoriteLocation, current: WeatherLocation) {
        const index = favorites.indexOf(item);
        const position = groupPosition(index, favorites.length, () => undefined);
        return groupRowClass(position) + (isCurrentLocation(item, current) ? ' modernGroupRowSelected' : '');
    }
    // modern: the region only, the coordinates are not useful at a glance
    function getFavoriteRegion(item: FavoriteLocation) {
        return [item.sys.state, item.sys.country].filter((text) => !!text).join(', ');
    }

    function setReorderOpacity(event: EventData, opacity: number) {
        if ('view' in event && event.view instanceof ContentView) {
            event.view.content.opacity = opacity;
        }
    }
    function onItemReordered(event: EventData) {
        setReorderOpacity(event, 1);
    }
    function onItemReorderStarting(event: EventData) {
        setReorderOpacity(event, 0.7);
    }
</script>

<page bind:this={page} actionBarHidden={true}>
    <drawer
        bind:this={drawer}
        class="pageContent"
        gestureHandlerOptions={{
            minDist: 50,
            failOffsetYStart: -40,
            failOffsetYEnd: 40
        }}
        leftSwipeDistance={50}
        onclose={onDrawerClose}
        onstart={onDrawerStart}>
        <gridlayout rows="auto,*" prop:mainContent>
            {#if !networkConnected && !weatherData}
                <label horizontalAlignment="center" row={1} text={l('no_network').toUpperCase()} verticalAlignment="middle" />
            {:else if weatherLocation && weatherData && !enoughData}
                <stackLayout horizontalAlignment="center" paddingLeft={28} paddingRight={28} row={1} verticalAlignment="middle">
                    {#if modern}
                        <label class="modernEmptyIcon" horizontalAlignment="center" text="mdi-clock-outline" verticalTextAlignment="center" />
                        <label class="modernEmptyTitle" text={lc('weather_outdated')} />
                        <label class="modernEmptyText" text={$sl('weather_outdated_desc', formatDate(weatherData.time, 'ddd LT', weatherLocation.timezone))} textWrap={true} />
                        <mdbutton class="modernButton" isEnabled={!loading} margin="4 0" ontap={manualRefreshWeather}>
                            <cspan fontFamily={$fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text="mdi-refresh" />
                            <cspan fontWeight={$accentFontWeight} text={'  ' + $slc('refresh')} />
                        </mdbutton>
                    {:else}
                        <label
                            fontSize={16 * $fontScale}
                            marginBottom={20}
                            text={$sl('weather_outdated_desc', formatDate(weatherData.time, 'ddd LT', weatherLocation.timezone))}
                            textAlignment="center"
                            textWrap={true} />
                        <mdbutton isEnabled={!loading} margin="4 0 4 0" textAlignment="center" variant="outline" verticalTextAlignment="center" ontap={manualRefreshWeather}>
                            <cspan fontFamily={$fonts.mdi} fontSize={20 * $fontScale} text="mdi-refresh" verticalAlignment="middle" />
                            <cspan ios:fontSize={16 * $fontScale} text={' ' + $sl('refresh').toUpperCase()} verticalAlignment="middle" />
                        </mdbutton>
                    {/if}
                </stackLayout>
            {:else if weatherLocation && !weatherData && loadFailed && apiKeyIssue && !loading}
                {@const providerClass = getProviderClass(provider)}
                {@const apiKeyDescription = providerClass.getApiKeyDescription()}
                <stackLayout horizontalAlignment="center" paddingLeft={28} paddingRight={28} row={1} verticalAlignment="middle">
                    {#if modern}
                        <label class="modernEmptyIcon" horizontalAlignment="center" text="mdi-key" verticalTextAlignment="center" />
                        <label class="modernEmptyTitle" text={lc(`provider.${provider}`) + ': ' + lc('api_key_required')} textWrap={true} />
                        {#if apiKeyDescription}
                            <label class="modernEmptyText" text={apiKeyDescription} textWrap={true} />
                        {/if}
                    {:else}
                        <label fontSize={16 * $fontScale} marginBottom={10} text={lc(`provider.${provider}`) + ': ' + lc('api_key_required')} textAlignment="center" textWrap={true} />
                        {#if apiKeyDescription}
                            <label fontSize={14 * $fontScale} marginBottom={10} text={apiKeyDescription} textAlignment="center" textWrap={true} />
                        {/if}
                    {/if}
                    {#if modern}
                        <!-- same rounded field as the city search: key icon, text, link to the provider website -->
                        <gridlayout class="modernSearchField" columns="auto,*,auto" margin="12 0 4 0" rows="auto">
                            <label class="modernMenuIcon modernSecondary" marginLeft={14} text="mdi-key" verticalAlignment="center" />
                            <textfield class="modernSearchInput" col={1} floating="false" hint={l('api_key')} text={apiKeyInput} variant="none" ontextChange={(event) => (apiKeyInput = event.value)} />
                            <IconButton col={2} gray={true} size={40} text="mdi-open-in-app" ontap={() => openLink(providerClass.getUrl())} />
                        </gridlayout>
                    {:else}
                        <gridlayout columns="*,auto" marginTop={8} rows="auto">
                            <textfield floating="false" hint={l('api_key')} text={apiKeyInput} ontextChange={(event) => (apiKeyInput = event.value)} />
                            <mdbutton class="icon-btn" col={1} text="mdi-open-in-app" variant="text" ontap={() => openLink(providerClass.getUrl())} />
                        </gridlayout>
                    {/if}
                    <mdbutton class={modern ? 'modernButton' : undefined} isEnabled={apiKeyInput.length > 0} margin="8 0" text={$sl('save')} variant={modern ? undefined : 'outline'} ontap={saveApiKey} />
                </stackLayout>
            {:else if weatherLocation && !weatherData && loadFailed && !loading}
                <stackLayout horizontalAlignment="center" paddingLeft={28} paddingRight={28} row={1} verticalAlignment="middle">
                    {#if modern}
                        <label class="modernEmptyIcon" horizontalAlignment="center" text="mdi-alert" verticalTextAlignment="center" />
                        <label class="modernEmptyTitle" text={lc('weather_load_failed')} />
                        <label class="modernEmptyText" text={$sl('weather_load_failed_desc', l(`provider.${provider}`))} textWrap={true} />
                        <mdbutton class="modernButton" margin="4 0" ontap={manualRefreshWeather}>
                            <cspan fontFamily={$fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text="mdi-refresh" />
                            <cspan fontWeight={$accentFontWeight} text={'  ' + $slc('refresh')} />
                        </mdbutton>
                    {:else}
                        <label fontSize={16 * $fontScale} marginBottom={20} text={$sl('weather_load_failed_desc', l(`provider.${provider}`))} textAlignment="center" textWrap={true} />
                        <mdbutton margin="4 0 4 0" textAlignment="center" variant="outline" verticalTextAlignment="center" ontap={manualRefreshWeather}>
                            <cspan fontFamily={$fonts.mdi} fontSize={20 * $fontScale} text="mdi-refresh" verticalAlignment="middle" />
                            <cspan ios:fontSize={16 * $fontScale} text={' ' + $sl('refresh').toUpperCase()} verticalAlignment="middle" />
                        </mdbutton>
                    {/if}
                </stackLayout>
            {:else if weatherLocation}
                <pullrefresh bind:this={pullRefresh} row={1} onrefresh={onPullToRefresh}>
                    <WeatherComponent {items} {weatherLocation} onradar={() => goToWeatherMap()} ontap={onTap} />
                </pullrefresh>
                <label
                    backgroundColor={new Color(colorBackground).setAlpha(100).hex}
                    fontSize={10}
                    horizontalAlignment="right"
                    android:marginBottom={$windowInset.bottom}
                    marginRight={6}
                    row="1"
                    text={$slc('powered_by', l(`provider.${provider}`))}
                    verticalAlignment="bottom" />
            {:else if modern}
                <stackLayout horizontalAlignment="center" paddingLeft={28} paddingRight={28} row={1} verticalAlignment="middle">
                    <label class="modernEmptyIcon" horizontalAlignment="center" text="mdi-weather-sunny" verticalTextAlignment="center" />
                    <label class="modernEmptyTitle" text={lc('choose_location')} />
                    <label class="modernEmptyText" text={$sl('no_location_desc')} textWrap={true} />
                    {#if gpsAvailable}
                        <mdbutton class="modernButton" margin="4 0" ontap={getLocationAndWeather}>
                            <cspan fontFamily={$fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text="mdi-crosshairs-gps" />
                            <cspan fontWeight={$accentFontWeight} text={'  ' + $slc('my_location')} />
                        </mdbutton>
                    {/if}
                    <mdbutton class="modernButtonOutline" margin="4 0" variant="outline" ontap={() => searchCity()}>
                        <cspan fontFamily={$fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text="mdi-magnify" />
                        <cspan fontWeight={$accentFontWeight} text={'  ' + $slc('search_location')} />
                    </mdbutton>
                    <mdbutton class="modernButtonText" margin="4 0" variant="text" ontap={selectLocationOnMap}>
                        <cspan fontFamily={$fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text="mdi-map-plus" />
                        <cspan fontWeight={$accentFontWeight} text={'  ' + $slc('select_location_map')} />
                    </mdbutton>
                </stackLayout>
            {:else}
                <stackLayout id="hodler" horizontalAlignment="center" paddingLeft={20} paddingRight={20} row={1} verticalAlignment="middle">
                    <label id="test" ios:iosAccessibilityAdjustsFontSize={false} fontSize={16 * $fontScale} marginBottom={20} text={$sl('no_location_desc')} textAlignment="center" textWrap={true} />
                    {#if gpsAvailable}
                        <mdbutton id="location" margin="4 0 4 0" textAlignment="center" variant="outline" verticalTextAlignment="center" ontap={getLocationAndWeather}>
                            <cspan fontFamily={$fonts.mdi} fontSize={20 * $fontScale} text="mdi-crosshairs-gps" verticalAlignment="middle" />
                            <cspan ios:fontSize={16 * $fontScale} text={' ' + $sl('my_location').toUpperCase()} verticalAlignment="middle" />
                        </mdbutton>
                    {/if}
                    <mdbutton id="search" margin="4 0 4 0" textAlignment="center" variant="outline" verticalTextAlignment="center" ontap={() => searchCity()}>
                        <cspan fontFamily={$fonts.mdi} fontSize={20 * $fontScale} text="mdi-magnify" verticalAlignment="middle" />
                        <cspan ios:fontSize={16 * $fontScale} text={' ' + $sl('search_location').toUpperCase()} verticalAlignment="middle" />
                    </mdbutton>
                    <mdbutton id="search_map" margin="4 0 4 0" textAlignment="center" variant="outline" verticalTextAlignment="center" ontap={selectLocationOnMap}>
                        <cspan fontFamily={$fonts.mdi} fontSize={20 * $fontScale} text="mdi-map-plus" verticalAlignment="middle" />
                        <cspan ios:fontSize={16 * $fontScale} text={' ' + $sl('select_location_map').toUpperCase()} verticalAlignment="middle" />
                    </mdbutton>
                </stackLayout>
            {/if}
            <CActionBar onMenuIcon={toggleDrawer} showMenuIcon title={getLocationName(weatherLocation)} onswipe={onSwipe}>
                {#snippet left()}<mdbutton class="actionBarButton"
                    col={1}
                    color={favoriteIconColor(weatherLocation)}
                    rippleColor="#EFB644"
                    text={favoriteIcon(weatherLocation)}
                    variant="text"
                    verticalAlignment="middle"
                    visibility={weatherLocation ? 'visible' : 'collapse'}
                    ontap={() => toggleFavorite(weatherLocation, true)} />{/snippet}
                <mdbutton
                    class="actionBarButton"
                    color="#EFB644"
                    rippleColor="#EFB644"
                    text="mdi-alert"
                    variant="text"
                    verticalAlignment="middle"
                    visibility={!loading && weatherData?.alerts?.length > 0 ? 'visible' : 'collapse'}
                    ontap={() => showAlerts()} />
                <mdbutton class="actionBarButton" text="mdi-magnify" variant="text" verticalAlignment="middle" ontap={() => searchCity()} />

                <mdbutton id="menu_button" class="actionBarButton" text="mdi-dots-vertical" variant="text" verticalAlignment="middle" ontap={showOptions} />
            </CActionBar>
            <progress backgroundColor="transparent" busy={loading} indeterminate={true} row={1} verticalAlignment="top" />
        </gridlayout>
        <gridlayout prop:leftDrawer class="drawer" rows="auto,*,auto" width="300" android:marginTop={$windowInset.top}>
            {#if modern}
                <gridlayout columns="*,auto" padding="10 6 4 22">
                    <label class="actionBarTitle" text={$slc('favorites')} verticalTextAlignment="center" />
                    <mdbutton class="actionBarButton" col={1} text="mdi-magnify" variant="text" ontap={() => searchCity()} />
                </gridlayout>
            {:else}
                <label class="actionBarTitle" margin="20 20 20 20" text={$slc('favorites')} />
            {/if}
            <!-- the cells keep a frozen slot scope: rebuild them to follow the design style -->
            {#key modern}
                <CollectionViewList
                    bind:element={favoriteCollectionView}
                    id="favorite"
                    items={favorites}
                    reorderEnabled={true}
                    reorderLongPressEnabled={true}
                    android:paddingBottom={$windowInset.bottom}
                    row={1}
                    onitemReorderStarting={onItemReorderStarting}
                    onitemReordered={onItemReordered}>
                    {#snippet children({ item })}
                        {#if modern}
                            <!-- one card, selected row highlighted, local time and time difference on the right -->
                            <gridlayout class={favoriteRowClass(item, weatherLocation)} columns="auto,*,auto,auto" padding="10 2 10 12" rippleColor={colorOnSurface} ontap={() => saveLocation(item)}>
                                <label
                                    class="modernTile modernTileRound"
                                    color={isCurrentLocation(item, weatherLocation) ? '#EF9F27' : '#888780'}
                                    text="mdi-map-marker-circle"
                                    verticalAlignment="center"
                                    verticalTextAlignment="center" />
                                <!-- each line has its own right column: the region takes the width left by the selected / time difference label only -->
                                <stacklayout col={1} marginLeft={12} verticalAlignment="center">
                                    <gridlayout columns="*,auto">
                                        <label class="modernTitle modernStrong" lineBreak="end" maxLines={2} text={getLocationName(item)} textWrap={true} />
                                        <label class="modernSubtitle modernStrong" col={1} marginLeft={8} text={formatTime(Date.now(), 'LT', item.timezone)} textAlignment="right" />
                                    </gridlayout>
                                    <gridlayout columns="*,auto">
                                        <label class="modernSubtitle modernEllipsis" text={getFavoriteRegion(item)} />
                                        <label
                                            class={isCurrentLocation(item, weatherLocation) ? 'modernSubtitle modernAccent' : 'modernSubtitle'}
                                            col={1}
                                            marginLeft={8}
                                            text={isCurrentLocation(item, weatherLocation) ? lc('selected') : timeDifferenceLabel(item.timezoneOffset, weatherLocation?.timezoneOffset)}
                                            textAlignment="right" />
                                    </gridlayout>
                                </stacklayout>
                                <IconButton col={3} gray={true} size={36} text="mdi-dots-vertical" verticalAlignment="center" ontap={(event) => showFavMenu(item, event)} />
                            </gridlayout>
                        {:else}
                            <gridlayout
                                borderBottomColor={colorOutlineVariant}
                                borderBottomWidth={1}
                                borderRightColor={colorPrimary}
                                borderRightWidth={isCurrentLocation(item, weatherLocation) ? 6 : 0}
                                columns="*,auto"
                                padding={10}
                                rippleColor={colorOnSurface}
                                ontap={() => saveLocation(item)}>
                                <stacklayout marginRight={30}>
                                    <label
                                        color={colorOnSurface}
                                        disableCss={true}
                                        fontSize={17 * $fontScale}
                                        fontWeight="bold"
                                        lineBreak="end"
                                        maxLines={2}
                                        text={getLocationName(item)}
                                        textWrap={true} />
                                    <label color={colorOnSurfaceVariant} disableCss={true} fontSize={14 * $fontScale} text={getFavoriteSubtitle(item)} textWrap={true} />
                                </stacklayout>
                                <label
                                    col={1}
                                    color={colorOnSurfaceVariant}
                                    disableCss={true}
                                    fontSize={14 * $fontScale}
                                    paddingTop={3 * $fontScale}
                                    text={formatTime(Date.now(), 'LT', item.timezone)}
                                    textWrap={true}
                                    verticalAlignment="top"
                                    visibility={item.timezone ? 'visible' : 'hidden'} />
                                <IconButton col={1} gray={true} horizontalAlignment="right" size={40} text="mdi-dots-vertical" verticalAlignment="bottom" ontap={(event) => showFavMenu(item, event)} />
                            </gridlayout>
                        {/if}
                    {/snippet}
                </CollectionViewList>
            {/key}
            {#if modern}
                <mdbutton class="modernButtonOutline" margin="8 18 12 18" android:marginBottom={12 + $windowInset.bottom} row={2} variant="outline" ontap={() => searchCity()}>
                    <!-- spans do not inherit the button css weight: the accent (emphasis) weight -->
                    <cspan fontFamily={$fonts.mdi} fontSize={18 * $fontScale} fontWeight="normal" text="mdi-plus" />
                    <cspan fontWeight={$accentFontWeight} text={'  ' + lc('add_location')} />
                </mdbutton>
            {/if}
        </gridlayout>
    </drawer>
</page>
