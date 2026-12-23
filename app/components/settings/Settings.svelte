<script lang="ts">
    import { share } from '@akylas/nativescript-app-utils/share';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CheckBox } from '@nativescript-community/ui-checkbox';
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import { openFilePicker, saveFile } from '@nativescript-community/ui-document-picker';
    import { Label } from '@nativescript-community/ui-label';
    import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
    import { confirm, prompt } from '~/utils/ui/dialogs';
    import { showSnack } from '~/utils/ui/snack';
    import { TextField } from '@nativescript-community/ui-textfield';
    import { TextView } from '@nativescript-community/ui-textview';
    import { Application, ApplicationSettings, Color, File, ObservableArray, Page, ScrollView, StackLayout, TouchGestureEventData, Utils, View } from '@nativescript/core';
    import { inappItems, presentInAppSponsorBottomsheet } from '@shared/utils/inapp-purchase';
    import { Sentry, startSentry, stopSentry } from '@shared/utils/sentry';
    import { showError } from '@shared/utils/showError';
    import { navigate } from '@shared/utils/svelte/ui';
    import dayjs from 'dayjs';
    import { untrack } from 'svelte';
    import CActionBar from '~/components/common/CActionBar.svelte';
    import ListItemAutoSize from '~/components/common/ListItemAutoSize.svelte';
    import SettingsRowIcon from '~/components/settings/SettingsRowIcon.svelte';
    import {
        ACCENT_FONT_WEIGHT,
        ALERT_OPTION_MAX_HEIGHT,
        ALWAYS_SHOW_PRECIP_PROB,
        ANIMATIONS_ENABLED,
        CHARTS_LANDSCAPE,
        CHARTS_PORTRAIT_FULLSCREEN,
        DATA_INTENSITY,
        DEFAULT_DAILY_DATA_ALIGNMENT,
        DEFAULT_DAILY_DATE_FORMAT,
        DEFAULT_HOURLYMAIN_DATA,
        DEFAULT_HOURLY_ODD_COLORS,
        DESIGN_STYLE,
        FEELS_LIKE_TEMPERATURE,
        HOURLY_VIEW_MODE,
        MAIN_CHART_NB_HOURS,
        MAIN_CHART_VISIBLE_HOURS,
        MAX_NB_DAYS_FORECAST,
        MIN_UV_INDEX,
        NB_DAYS_FORECAST,
        NB_HOURS_FORECAST,
        NB_MINUTES_FORECAST,
        SETTINGS_ACCENT_FONT_WEIGHT,
        SETTINGS_ALWAYS_SHOW_PRECIP_PROB,
        SETTINGS_DAILY_DATA_ALIGNMENT,
        SETTINGS_DAILY_DATE_FORMAT,
        SETTINGS_DATA_INTENSITY,
        SETTINGS_DESIGN_STYLE,
        SETTINGS_ENABLE_CRASH_REPORT,
        SETTINGS_FEELS_LIKE_TEMPERATURES,
        SETTINGS_HOURLY_MAIN_DATA,
        SETTINGS_HOURLY_ODD_COLORS,
        SETTINGS_HOURLY_VIEW_MODE,
        SETTINGS_IMPERIAL,
        SETTINGS_LANGUAGE,
        SETTINGS_MAIN_CHART_NB_HOURS,
        SETTINGS_MAIN_CHART_VISIBLE_HOURS,
        SETTINGS_METRIC_CM_TO_MM,
        SETTINGS_METRIC_TEMP_DECIMAL,
        SETTINGS_MIN_UV_INDEX,
        SETTINGS_PROVIDER,
        SETTINGS_PROVIDER_AQI,
        SETTINGS_SHOW_CURRENT_DAY_DAILY,
        SETTINGS_SHOW_DAILY_IN_CURRENTLY,
        SETTINGS_SHOW_EMPTY_DATA,
        SETTINGS_SHOW_MINUTELY_PRECIP,
        SETTINGS_SWIPE_ACTION_BAR_PROVIDER,
        SETTINGS_UNITS,
        SETTINGS_WEATHER_DATA_LAYOUT,
        SHOW_CURRENT_DAY_DAILY,
        SHOW_DAILY_IN_CURRENTLY,
        SHOW_EMPTY_DATA,
        SHOW_MINUTELY_PRECIP,
        SWIPE_ACTION_BAR_PROVIDER,
        WEATHER_DATA_LAYOUT
    } from '~/helpers/constants';
    import { clock_24, getLocaleDisplayName, l, lc, onLanguageChanged, selectLanguage, slc } from '~/helpers/locale';
    import { Themes, getColorThemeDisplayName, getThemeDisplayName, onThemeChanged, selectColorTheme, selectTheme, theme } from '~/helpers/theme';
    import { AVAILABLE_UINTS, UNIT_FAMILIES } from '~/helpers/units';
    import { networkService } from '~/services/api';
    import { gadgetbridgeService } from '~/services/gadgetbridge';
    import { iconService } from '~/services/icon';
    import { getLibreWXRSettings, getRadarWidgetSettings, getWeatherMapSourceSetting } from '~/services/providers/librewxr';
    import { MaptilerProvider, getWeatherMapSettings } from '~/services/providers/maptiler';
    import { getModuleSettings } from '~/modules/registry';
    import { getAqiProviderKeys, getAqiProviderType, getProviderSettins, getProviderType, getWeatherProviderKeys } from '~/services/providers/weatherproviderfactory';
    import { AVAILABLE_WEATHER_DATA, AVAILABLE_WEATHER_DATA_MAIN_HOURLY, WeatherProps, getWeatherDataIcon, getWeatherDataTitle, weatherDataService } from '~/services/weatherData';
    import { confirmRestartApp, createView, getDateFormatHTMLArgs, hideLoading, openLink, selectValue, showLoading, showSliderPopover } from '~/utils/ui';
    import {
        accentFontWeight,
        colors,
        designStyle,
        fontScale,
        fonts,
        iconColor,
        imperial,
        metricDecimalTemp,
        onFontScaleChanged,
        onUnitsChanged,
        unitCMToMM,
        unitsSettings,
        windowInset
    } from '~/variables';
    import { groupPosition } from '~/utils/settings/settingsGroups';
    import { groupRowClass } from '~/utils/settings/groupClass';
    import { get } from 'svelte/store';
    import { styleModernSwitch } from '~/utils/ui/modernSwitch';
    import { modernDataColor, styledDataIcon } from '~/utils/design/designStyle';
    import { modernColors } from '~/helpers/modernTheme';
    import { pickColor } from '~/utils/ui/pickColor';
    import IconButton from '../common/IconButton.svelte';

    enum PromptOutcome {
        Save,
        Clear,
        Ignore
    }

    // the neutral button resolves the prompt with `result: undefined`, cancel with `false`
    function promptOutcome(answer?: { result?: boolean; text: string }): PromptOutcome {
        if (!answer) {
            return PromptOutcome.Ignore;
        }
        if (answer.result === undefined) {
            return PromptOutcome.Clear;
        }
        return answer.result && answer.text.length > 0 ? PromptOutcome.Save : PromptOutcome.Ignore;
    }
    const version = __APP_VERSION__ + ' Build ' + __APP_BUILD_NUMBER__;
    // modern: section icons on a tile in the data palette colors
    const MODERN_ICON_COLORS = {
        'mdi-cards-outline': '#7F77DD',
        'mdi-translate': '#5DCAA5',
        'mdi-weather-partly-cloudy': '#EF9F27',
        'mdi-temperature-celsius': '#D85A30',
        'mdi-cloud-circle': '#378ADD',
        'mdi-gauge': '#97C459',
        'mdi-chart-bar': '#888780',
        'mdi-clock-outline': '#888780',
        'mdi-map': '#888780',
        'mdi-map-marker-circle': '#378ADD',
        'mdi-widgets': '#7F77DD',
        'mdi-link-variant': '#5DCAA5',
        'mdi-bug-outline': '#E24B4A',
        'mdi-bullhorn': '#EF9F27',
        'mdi-information-outline': '#888780',
        'mdi-star-outline': '#EF9F27',
        'mdi-radar': '#378ADD',
        'mdi-palette': '#D4537E',
        'mdi-theme-light-dark': '#7F77DD',
        'mdi-format-list-bulleted-square': '#378ADD',
        'mdi-format-bold': '#888780',
        'mdi-format-align-center': '#888780',
        'mdi-eye': '#5DCAA5',
        'mdi-circle-opacity': '#378ADD',
        'mdi-calendar': '#EF9F27',
        'mdi-phone-rotate-landscape': '#378ADD',
        'mdi-fullscreen': '#378ADD',
        'mdi-ruler': '#97C459',
        'mdi-thermometer': '#D85A30',
        'mdi-umbrella-outline': '#378ADD',
        'mdi-snowflake': '#5DCAA5',
        'mdi-weather-windy': '#5DCAA5',
        'mdi-animation': '#7F77DD',
        'mdi-leaf': '#97C459',
        'mdi-timer-outline': '#EF9F27',
        'mdi-swap-horizontal': '#888780',
        'mdi-weather-sunny': '#EF9F27',
        'mdi-sun-thermometer-outline': '#D85A30',
        'mdi-weather-sunny-alert': '#EF9F27',
        'mdi-refresh': '#378ADD',
        'mdi-watch': '#7F77DD',
        'mdi-chart-line': '#888780',
        'mdi-open-in-app': '#7F77DD',
        'mdi-share-variant': '#378ADD',
        'mdi-export': '#378ADD',
        'mdi-import': '#378ADD',
        'mdi-crosshairs-gps': '#378ADD',
        'mdi-format-size': '#888780',
        'mdi-resize': '#888780',
        'mdi-repeat': '#7F77DD',
        'mdi-clock-fast': '#EF9F27',
        'mdi-gradient-horizontal': '#7F77DD',
        'mdi-history': '#888780',
        'mdi-layers': '#5DCAA5',
        'mdi-server': '#888780',
        'mdi-key': '#EF9F27',
        'mdi-speedometer': '#97C459',
        'mdi-timelapse': '#EF9F27',
        'mdi-blur': '#378ADD'
    };
    const MODERN_DONATE_COLOR = '#D4537E';
    const storeSettings = {};
    type SettingsItem = Record<string, any>;

    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    // technique for only specific properties to get updated on store change
    const { colorOnBackground, colorOnSurfaceVariant, colorPrimary } = $derived($colors);
    const modern = $derived($designStyle === 'modern');
    // the default radar widget background: the section color
    const defaultSectionColor = $derived(modern ? $modernColors.colorModernCard : $colors.colorSurfaceContainer);
    // the rows depend on the style (segmented theme, section headers): rebuild them when it changes
    let shownModern = get(designStyle) === 'modern';
    $effect(() => {
        if (modern !== shownModern) {
            shownModern = modern;
            untrack(refresh);
        }
    });
    // modern: light tint behind the rows (cards) and the section icons
    const { bottom: windowInsetBottom } = $derived($windowInset);

    let collectionView = $state.raw<NativeViewElementNode<CollectionView>>();
    let page: NativeViewElementNode<Page>;

    let items = $state.raw<ObservableArray<any>>();

    const inAppAvailable = PLAY_STORE_BUILD && inappItems?.length > 0;

    interface Props {
        title?: string;
        reorderEnabled?: boolean;
        onReordered?: (items) => void;
        actionBarButtons?: { icon: string; id: string }[];
        subSettingsOptions?: string;
        options?: (page, updateItem) => Promise<any[]>;
    }
    const {
        title = null,
        reorderEnabled = false,
        onReordered = null,
        actionBarButtons = [
            { icon: 'mdi-share-variant', id: 'share' },
            { icon: 'mdi-github', id: 'github' }
        ],
        subSettingsOptions = null,
        options = null
    }: Props = $props();
    // built from subSettingsOptions when the page is not given its own
    const settingsOptions = $derived(options ?? (subSettingsOptions ? getSubSettings(subSettingsOptions) : null));
    // a widget config screen runs in another activity: rebuilding the list while this one is stopped crashes on resume
    let refreshWidgetsOnLoad = false;
    function refreshWidgets() {
        if (page?.nativeView?.isLoaded) {
            refresh();
        } else {
            refreshWidgetsOnLoad = true;
        }
    }
    function onPageLoaded() {
        if (refreshWidgetsOnLoad) {
            refreshWidgetsOnLoad = false;
            refresh();
        }
    }
    $effect(() => {
        if (subSettingsOptions === 'widgets') {
            Application.on('widgetAdded', refreshWidgets);
            Application.on('widgetRemoved', refreshWidgets);
            return () => {
                Application.off('widgetAdded', refreshWidgets);
                Application.off('widgetRemoved', refreshWidgets);
            };
        }
    });

    function getTitle(item) {
        switch (item.id) {
            case 'token':
                return lc(item.token);
            default:
                return item.title;
        }
    }
    function getDescription(item) {
        return typeof item.description === 'function' ? item.description(item) : item.description;
    }

    function getStoreSetting(key: string, defaultValue) {
        if (!storeSettings[key]) {
            storeSettings[key] = JSON.parse(ApplicationSettings.getString(key, defaultValue));
        }
        return storeSettings[key];
    }
    function saveReorderedSection(items: any[], enabledId: string, disabledId: string, settingsKey: string) {
        const enabledPosition = items.findIndex((entry) => entry.id === enabledId);
        const disabledPosition = items.findIndex((entry) => entry.id === disabledId);
        if (enabledPosition !== -1 && disabledPosition !== -1) {
            const newData = [...items.slice(enabledPosition + 1, disabledPosition)].map((entry) => entry.id);
            ApplicationSettings.setString(settingsKey, JSON.stringify(newData));
        }
    }

    // appearance values shown by their title
    const LAYOUT_TITLE_KEYS = { default: 'blocks', chips: 'chips', grid: 'grid' };
    const WEIGHT_TITLE_KEYS = { 500: 'font_weight_medium', 600: 'font_weight_semibold', 700: 'font_weight_bold' };
    function getSubSettings(id: string) {
        switch (id) {
            case 'appearance':
                return async () => [
                    get(designStyle) === 'modern'
                        ? {
                              // modern: a segmented control instead of a picker
                              type: 'segmented',
                              id: 'theme',
                              title: lc('theme.title'),
                              segments: (['auto', 'light', 'dark', 'black'] as const).map((value: Themes) => ({ value, title: getThemeDisplayName(value) })),
                              current: () => theme
                          }
                        : {
                              id: 'theme',
                              description: () => getThemeDisplayName(),
                              title: lc('theme.title')
                          },
                    {
                        id: 'color_theme',
                        description: () => getColorThemeDisplayName(),
                        modernValue: () => getColorThemeDisplayName(),
                        icon: 'mdi-palette',
                        title: lc('color_theme.title')
                    },
                    {
                        type: 'switch',
                        id: 'auto_black',
                        icon: 'mdi-theme-light-dark',
                        title: lc('auto_black'),
                        value: ApplicationSettings.getBoolean('auto_black', false)
                    },
                    {
                        icon: 'mdi-format-size',
                        id: 'font_scale',
                        modernValue: () => get(fontScale).toFixed(2),
                        title: lc('font_scale')
                    },

                    {
                        type: 'sectionheader',
                        title: lc('daily')
                    },
                    {
                        id: 'setting',
                        valueType: 'string',
                        key: SETTINGS_WEATHER_DATA_LAYOUT,
                        icon: 'mdi-format-list-bulleted-square',
                        title: lc('weather_data_layout'),
                        values: [
                            { value: 'default', title: lc('blocks'), subtitle: lc('blocks_desc') },
                            { value: 'chips', title: lc('chips'), subtitle: lc('chips_desc') },
                            { value: 'grid', title: lc('grid'), subtitle: lc('grid_desc') }
                        ],
                        // currentValue: the stored value, rightValue: its title
                        currentValue: () => ApplicationSettings.getString(SETTINGS_WEATHER_DATA_LAYOUT, WEATHER_DATA_LAYOUT),
                        rightValue: () => lc(LAYOUT_TITLE_KEYS[ApplicationSettings.getString(SETTINGS_WEATHER_DATA_LAYOUT, WEATHER_DATA_LAYOUT)] ?? 'blocks')
                    },
                    {
                        id: 'setting',
                        valueType: 'string',
                        key: SETTINGS_DESIGN_STYLE,
                        icon: 'mdi-cards-outline',
                        title: lc('design_style'),
                        values: [
                            { value: 'classic', title: lc('classic_view') },
                            { value: 'modern', title: lc('modern') }
                        ],
                        currentValue: () => ApplicationSettings.getString(SETTINGS_DESIGN_STYLE, DESIGN_STYLE),
                        rightValue: () => lc(ApplicationSettings.getString(SETTINGS_DESIGN_STYLE, DESIGN_STYLE) === 'classic' ? 'classic_view' : 'modern')
                    },
                    {
                        id: 'setting',
                        valueType: 'number',
                        key: SETTINGS_ACCENT_FONT_WEIGHT,
                        icon: 'mdi-format-bold',
                        title: lc('accent_font_weight'),
                        values: [
                            { value: 500, title: lc('font_weight_medium') },
                            { value: 600, title: lc('font_weight_semibold') },
                            { value: 700, title: lc('font_weight_bold') }
                        ],
                        currentValue: () => ApplicationSettings.getNumber(SETTINGS_ACCENT_FONT_WEIGHT, ACCENT_FONT_WEIGHT),
                        rightValue: () => lc(WEIGHT_TITLE_KEYS[ApplicationSettings.getNumber(SETTINGS_ACCENT_FONT_WEIGHT, ACCENT_FONT_WEIGHT)] ?? 'font_weight_bold')
                    },
                    {
                        type: 'switch',
                        id: SETTINGS_SHOW_EMPTY_DATA,
                        icon: 'mdi-eye',
                        title: lc('show_empty_data'),
                        description: lc('show_empty_data_desc'),
                        value: ApplicationSettings.getBoolean(SETTINGS_SHOW_EMPTY_DATA, SHOW_EMPTY_DATA)
                    },
                    {
                        type: 'switch',
                        id: SETTINGS_DATA_INTENSITY,
                        icon: 'mdi-circle-opacity',
                        title: lc('data_intensity'),
                        description: lc('data_intensity_desc'),
                        value: ApplicationSettings.getBoolean(SETTINGS_DATA_INTENSITY, DATA_INTENSITY)
                    },
                    {
                        key: SETTINGS_DAILY_DATA_ALIGNMENT,
                        id: 'setting',
                        valueType: 'string',
                        icon: 'mdi-format-align-center',
                        title: lc('daily_view_data_alignment'),
                        values: [
                            {
                                value: 'left',
                                title: lc('left')
                            },
                            {
                                value: 'center',
                                title: lc('center')
                            },
                            {
                                value: 'right',
                                title: lc('right')
                            }
                        ],
                        currentValue: () => ApplicationSettings.getString(SETTINGS_DAILY_DATA_ALIGNMENT, DEFAULT_DAILY_DATA_ALIGNMENT),
                        rightValue: () => lc(ApplicationSettings.getString(SETTINGS_DAILY_DATA_ALIGNMENT, DEFAULT_DAILY_DATA_ALIGNMENT))
                    }
                ];
            case 'debugging':
                return async () => [
                    ...(PLAY_STORE_BUILD
                        ? [
                              {
                                  type: 'switch',
                                  id: SETTINGS_ENABLE_CRASH_REPORT,
                                  icon: 'mdi-bug-outline',
                                  title: lc('crash_report'),
                                  description: lc('crash_report_desc'),
                                  value: ApplicationSettings.getBoolean(SETTINGS_ENABLE_CRASH_REPORT, PLAY_STORE_BUILD)
                              }
                          ]
                        : []),
                    // dev builds: every widget preview on one page
                    ...(WIDGETS && !PRODUCTION ? [{ id: 'widgets_gallery', title: lc('widgets_gallery'), icon: 'mdi-widgets' }] : [])
                ];
            case 'locales':
                return async () => [
                    {
                        id: SETTINGS_LANGUAGE,
                        description: () => getLocaleDisplayName(),
                        modernValue: () => getLocaleDisplayName(),
                        icon: 'mdi-translate',
                        title: lc('language')
                    },
                    {
                        type: 'switch',
                        id: 'clock_24',
                        icon: 'mdi-clock-outline',
                        title: lc('clock_24'),
                        value: clock_24
                    },
                    {
                        type: 'prompt',
                        valueType: 'string',
                        id: 'setting',
                        key: SETTINGS_DAILY_DATE_FORMAT,
                        default: () => ApplicationSettings.getString(SETTINGS_DAILY_DATE_FORMAT, DEFAULT_DAILY_DATE_FORMAT),
                        description: lc('daily_date_format_description'),
                        icon: 'mdi-calendar',
                        title: lc('daily_date_format'),
                        full_description: lc('daily_date_format_fulldesc', ...getDateFormatHTMLArgs()),
                        useHTML: true,
                        onLinkTap: ({ link }) => {
                            openLink(link);
                        },
                        textFieldProperties: {
                            autocapitalizationType: 'none',
                            autocorrect: false
                        }
                    }
                ];
            case 'charts':
                return async () => [
                    {
                        type: 'switch',
                        id: 'charts_landscape',
                        icon: 'mdi-phone-rotate-landscape',
                        title: lc('charts_landscape'),
                        value: ApplicationSettings.getBoolean('charts_landscape', CHARTS_LANDSCAPE)
                    },
                    {
                        type: 'switch',
                        id: 'charts_portrait_fullscreen',
                        icon: 'mdi-fullscreen',
                        title: lc('charts_portrait_fullscreen'),
                        value: ApplicationSettings.getBoolean('charts_portrait_fullscreen', CHARTS_PORTRAIT_FULLSCREEN)
                    }
                ];
            case 'units':
                return async () => [
                    {
                        type: 'switch',
                        id: SETTINGS_IMPERIAL,
                        icon: 'mdi-ruler',
                        title: lc('imperial_units'),
                        description: lc('imperial_units_desc'),
                        value: $imperial
                    },
                    {
                        type: 'switch',
                        id: SETTINGS_METRIC_TEMP_DECIMAL,
                        icon: 'mdi-temperature-celsius',
                        title: lc('metric_temp_decimal'),
                        value: metricDecimalTemp
                    },
                    {
                        type: 'switch',
                        id: SETTINGS_METRIC_CM_TO_MM,
                        icon: 'mdi-ruler',
                        title: lc('units_cm_to_mm'),
                        description: lc('units_cm_to_mm_desc'),
                        value: unitCMToMM
                    },
                    {
                        type: 'sectionheader',
                        title: lc('custom_units')
                    },
                    {
                        id: 'store_setting',
                        store: unitsSettings,
                        storeKey: SETTINGS_UNITS,
                        key: UNIT_FAMILIES.Temperature,
                        valueType: 'string',
                        icon: 'mdi-thermometer',
                        title: lc('temperature'),
                        rightValue: () => unitsSettings[UNIT_FAMILIES.Temperature],
                        values: AVAILABLE_UINTS[UNIT_FAMILIES.Temperature].map((unit) => ({ title: unit, value: unit }))
                    },
                    {
                        id: 'store_setting',
                        store: unitsSettings,
                        storeKey: SETTINGS_UNITS,
                        key: UNIT_FAMILIES.Distance,
                        valueType: 'string',
                        icon: 'mdi-ruler',
                        title: lc('distance'),
                        rightValue: () => unitsSettings[UNIT_FAMILIES.Distance],
                        values: AVAILABLE_UINTS[UNIT_FAMILIES.Distance].map((unit) => ({ title: unit, value: unit }))
                    },
                    {
                        id: 'store_setting',
                        store: unitsSettings,
                        storeKey: SETTINGS_UNITS,
                        key: UNIT_FAMILIES.Precipitation,
                        valueType: 'string',
                        icon: 'mdi-umbrella-outline',
                        title: lc('precipitation'),
                        rightValue: () => unitsSettings[UNIT_FAMILIES.Precipitation],
                        values: AVAILABLE_UINTS[UNIT_FAMILIES.Precipitation].map((unit) => ({ title: unit, value: unit }))
                    },
                    {
                        id: 'store_setting',
                        store: unitsSettings,
                        storeKey: SETTINGS_UNITS,
                        key: UNIT_FAMILIES.DistanceSmall,
                        valueType: 'string',
                        icon: 'mdi-snowflake',
                        title: lc('snow'),
                        rightValue: () => unitsSettings[UNIT_FAMILIES.DistanceSmall],
                        values: AVAILABLE_UINTS[UNIT_FAMILIES.DistanceSmall].map((unit) => ({ title: unit, value: unit }))
                    },
                    {
                        id: 'store_setting',
                        store: unitsSettings,
                        storeKey: SETTINGS_UNITS,
                        key: UNIT_FAMILIES.Speed,
                        valueType: 'string',
                        icon: 'mdi-weather-windy',
                        title: lc('speed'),
                        rightValue: () => unitsSettings[UNIT_FAMILIES.Speed],
                        values: AVAILABLE_UINTS[UNIT_FAMILIES.Speed].map((unit) => ({ title: unit, value: unit }))
                    },
                    {
                        id: 'store_setting',
                        store: unitsSettings,
                        storeKey: SETTINGS_UNITS,
                        key: UNIT_FAMILIES.Pressure,
                        valueType: 'string',
                        icon: 'mdi-gauge',
                        title: lc('pressure'),
                        rightValue: () => unitsSettings[UNIT_FAMILIES.Pressure],
                        values: AVAILABLE_UINTS[UNIT_FAMILIES.Pressure].map((unit) => ({ title: unit, value: unit }))
                    }
                ];
            case 'icons':
                return async (page, updateItem) => [
                    {
                        type: 'switch',
                        id: 'animations',
                        icon: 'mdi-animation',
                        title: lc('animations'),
                        description: lc('animations_desc'),
                        value: ApplicationSettings.getBoolean('animations', ANIMATIONS_ENABLED)
                    },
                    {
                        type: 'image',
                        id: 'icon_pack',
                        title: lc('icon_pack'),
                        description: () => iconService.getPackName(),
                        image: () => iconService.getPackIcon(),
                        async onTap(item) {
                            const values = (await iconService.getAvailableThemes()).map((iconTheme) => ({
                                title: iconTheme.name,
                                subtitle: iconTheme.description,
                                data: iconTheme.id,
                                type: 'checkbox_image',
                                image: iconTheme.icon,
                                imageWidth: iconTheme.imageWidth,
                                imageMargin: iconTheme.imageMargin
                            }));
                            const data = await selectValue<string>(
                                values,
                                iconService.iconSet,
                                {
                                    title: lc('icon_pack')
                                },
                                {
                                    height: Math.min(values.length * 90 * $fontScale, ALERT_OPTION_MAX_HEIGHT)
                                }
                            );
                            if (data) {
                                ApplicationSettings.setString('icon_set', data);
                                updateItem(item, 'id');
                            }
                        }
                    }
                ];
            case 'providers':
                return async () => {
                    const options: SettingsItem[] = [
                        {
                            key: SETTINGS_PROVIDER,
                            id: 'setting',
                            valueType: 'string',
                            description: () => lc('provider.' + getProviderType()),
                            modernValue: () => lc('provider.' + getProviderType()),
                            icon: 'mdi-cloud-circle',
                            title: lc('provider.title'),
                            currentValue: getProviderType,
                            values: getWeatherProviderKeys().map((key) => ({ value: key, title: lc('provider.' + key) }))
                        },
                        {
                            key: SETTINGS_PROVIDER_AQI,
                            id: 'setting',
                            valueType: 'string',
                            description: () => lc('provider_aqi.' + getAqiProviderType()),
                            modernValue: () => lc('provider_aqi.' + getAqiProviderType()),
                            icon: 'mdi-leaf',
                            title: lc('provider_aqi.title'),
                            currentValue: getAqiProviderType,
                            values: getAqiProviderKeys().map((key) => ({ value: key, title: lc('provider_aqi.' + key) }))
                        },
                        {
                            key: 'forecast_nb_days',
                            id: 'setting',
                            icon: 'mdi-calendar',
                            title: lc('forecast_nb_days'),
                            values: Array.from(Array(MAX_NB_DAYS_FORECAST), (_, index) => ({ value: index + 1, title: index + 1 })),
                            rightValue: () => ApplicationSettings.getNumber('forecast_nb_days', NB_DAYS_FORECAST)
                        },
                        {
                            key: 'forecast_nb_hours',
                            id: 'setting',
                            icon: 'mdi-clock-outline',
                            title: lc('forecast_nb_hours'),
                            values: Array.from(Array(MAX_NB_DAYS_FORECAST * 2), (_, index) => ({ value: (index + 1) * 12, title: (index + 1) * 12 })),
                            rightValue: () => ApplicationSettings.getNumber('forecast_nb_hours', NB_HOURS_FORECAST)
                        },
                        {
                            key: 'forecast_nb_minutes',
                            id: 'setting',
                            icon: 'mdi-timer-outline',
                            title: lc('forecast_nb_minutes'),
                            values: Array.from(Array(120), (_, index) => ({ value: index + 1, title: index + 1 })),
                            rightValue: () => ApplicationSettings.getNumber('forecast_nb_minutes', NB_MINUTES_FORECAST)
                        },
                        {
                            type: 'switch',
                            id: SETTINGS_SHOW_MINUTELY_PRECIP,
                            icon: 'mdi-chart-bar',
                            title: lc('show_minutely_precip'),
                            description: lc('show_minutely_precip_desc'),
                            value: ApplicationSettings.getBoolean(SETTINGS_SHOW_MINUTELY_PRECIP, SHOW_MINUTELY_PRECIP)
                        },
                        {
                            type: 'switch',
                            id: SETTINGS_SWIPE_ACTION_BAR_PROVIDER,
                            icon: 'mdi-swap-horizontal',
                            title: lc('swipe_actionbar_provider'),
                            description: lc('swipe_actionbar_provider_desc'),
                            value: ApplicationSettings.getBoolean(SETTINGS_SWIPE_ACTION_BAR_PROVIDER, SWIPE_ACTION_BAR_PROVIDER)
                        },
                        ...getModuleSettings()
                    ];
                    [...getWeatherProviderKeys()].sort().forEach((provider) => {
                        const providerSettings = getProviderSettins(provider);
                        if (providerSettings?.length) {
                            options.push(
                                {
                                    type: 'sectionheader',
                                    title: lc(`provider.${provider}`)
                                },
                                ...providerSettings
                            );
                        }
                    });

                    return options;
                };
            case 'weather_data':
                return async () => {
                    const currentData = weatherDataService.currentWeatherData;
                    const currentSmallData = weatherDataService.currentSmallWeatherData;
                    const allData = currentData.concat(currentSmallData);
                    const disabledData = AVAILABLE_WEATHER_DATA.filter((entry) => allData.indexOf(entry) === -1);
                    const head: SettingsItem[] = [
                        {
                            type: 'switch',
                            id: SETTINGS_SHOW_CURRENT_DAY_DAILY,
                            icon: 'mdi-calendar',
                            title: lc('show_current_day_daily'),
                            value: ApplicationSettings.getBoolean(SETTINGS_SHOW_CURRENT_DAY_DAILY, SHOW_CURRENT_DAY_DAILY)
                        },
                        {
                            type: 'switch',
                            id: SETTINGS_SHOW_DAILY_IN_CURRENTLY,
                            icon: 'mdi-weather-sunny',
                            title: lc('show_daily_in_currently'),
                            value: ApplicationSettings.getBoolean(SETTINGS_SHOW_DAILY_IN_CURRENTLY, SHOW_DAILY_IN_CURRENTLY)
                        },
                        {
                            type: 'switch',
                            id: SETTINGS_FEELS_LIKE_TEMPERATURES,
                            icon: 'mdi-sun-thermometer-outline',
                            title: lc('feels_like_temperatures'),
                            value: ApplicationSettings.getBoolean(SETTINGS_FEELS_LIKE_TEMPERATURES, FEELS_LIKE_TEMPERATURE)
                        },
                        {
                            type: 'switch',
                            id: SETTINGS_ALWAYS_SHOW_PRECIP_PROB,
                            icon: 'mdi-umbrella-outline',
                            title: lc('always_show_precip_prob'),
                            description: lc('always_show_precip_prob_desc'),
                            value: ApplicationSettings.getBoolean(SETTINGS_ALWAYS_SHOW_PRECIP_PROB, ALWAYS_SHOW_PRECIP_PROB)
                        },
                        {
                            key: SETTINGS_MIN_UV_INDEX,
                            id: 'setting',
                            icon: 'mdi-weather-sunny-alert',
                            title: lc('min_uv_index'),
                            values: Array.from(Array(10), (_, index) => ({ value: index + 1, title: index + 1 })),
                            rightValue: () => ApplicationSettings.getNumber(SETTINGS_MIN_UV_INDEX, MIN_UV_INDEX)
                        },
                        {
                            type: 'sectionheader',
                            id: 'enabled',
                            title: lc('enabled_weather_data')
                        }
                    ];
                    return head
                        .concat(currentData.map(weatherDataRow))
                        .concat([
                            {
                                type: 'sectionheader',
                                id: 'enabled_small',
                                reorder: true,
                                title: lc('enabled_small_weather_data')
                            }
                        ])
                        .concat(currentSmallData.map(weatherDataRow))
                        .concat([
                            {
                                type: 'sectionheader',
                                id: 'disabled',
                                reorder: true,
                                title: lc('disabled_weather_data')
                            }
                        ])
                        .concat(disabledData.map(weatherDataRow));
                };
            case 'map':
                return async () => [
                    { type: 'sectionheader', title: lc('weather_map') },
                    getWeatherMapSourceSetting(),
                    ...getWeatherMapSettings(),
                    { type: 'sectionheader', title: lc('librewxr') },
                    ...getLibreWXRSettings(),
                    { type: 'sectionheader', title: lc('maptiler') },
                    ...MaptilerProvider.getSettings(),
                    { type: 'sectionheader', title: lc('radar_widget') },
                    ...getRadarWidgetSettings()
                ];
            case 'geolocation':
                return async () => [
                    {
                        type: 'switch',
                        id: 'refresh_location_on_pull',
                        icon: 'mdi-refresh',
                        title: lc('refresh_location_on_pull'),
                        value: ApplicationSettings.getBoolean('refresh_location_on_pull', false)
                    }
                ];
            case 'integrations':
                if (!__ANDROID__) {
                    return async () => [];
                }
                return async () => [
                    {
                        type: 'switch',
                        id: 'gadgetbridge_enabled',
                        icon: 'mdi-watch',
                        title: lc('gadgetbridge_enabled'),
                        description: lc('gadgetbridge_enabled_desc'),
                        value: ApplicationSettings.getBoolean('gadgetbridge_enabled', false)
                    }
                ];
            case 'hourly':
                return async () => {
                    const currentData = JSON.parse(ApplicationSettings.getString(SETTINGS_HOURLY_MAIN_DATA, DEFAULT_HOURLYMAIN_DATA));
                    const disabledData = AVAILABLE_WEATHER_DATA_MAIN_HOURLY.filter((entry) => currentData.indexOf(entry) === -1);
                    const head: SettingsItem[] = [
                        {
                            type: 'switch',
                            id: SETTINGS_HOURLY_ODD_COLORS,
                            icon: 'mdi-palette',
                            title: lc('use_odd_colors_in_hourly'),
                            value: ApplicationSettings.getBoolean(SETTINGS_HOURLY_ODD_COLORS, DEFAULT_HOURLY_ODD_COLORS)
                        },
                        {
                            key: SETTINGS_HOURLY_VIEW_MODE,
                            id: 'setting',
                            valueType: 'string',
                            icon: 'mdi-chart-line',
                            title: lc('main_hourly_view_mode'),
                            values: [
                                { value: 'classic', title: lc('classic_view') },
                                { value: 'chart', title: lc('chart_view') },
                                { value: 'windy', title: lc('windy_view') }
                            ],
                            currentValue: () => ApplicationSettings.getString(SETTINGS_HOURLY_VIEW_MODE, HOURLY_VIEW_MODE),
                            rightValue: () => lc(ApplicationSettings.getString(SETTINGS_HOURLY_VIEW_MODE, HOURLY_VIEW_MODE) + '_view')
                        },
                        {
                            key: SETTINGS_MAIN_CHART_NB_HOURS,
                            id: 'setting',
                            icon: 'mdi-clock-outline',
                            title: lc('main_chart_nb_hours'),
                            values: Array.from(Array(MAX_NB_DAYS_FORECAST * 2), (_, index) => ({ value: (index + 1) * 12, title: (index + 1) * 12 })),
                            rightValue: () => ApplicationSettings.getNumber(SETTINGS_MAIN_CHART_NB_HOURS, MAIN_CHART_NB_HOURS)
                        },
                        {
                            key: SETTINGS_MAIN_CHART_VISIBLE_HOURS,
                            id: 'setting',
                            icon: 'mdi-eye',
                            title: lc('main_chart_visible_hours'),
                            description: lc('main_chart_visible_hours_desc'),
                            values: [6, 12, 24, 36, 48].map((hours) => ({ value: hours, title: hours })),
                            rightValue: () => ApplicationSettings.getNumber(SETTINGS_MAIN_CHART_VISIBLE_HOURS, MAIN_CHART_VISIBLE_HOURS)
                        },
                        {
                            type: 'sectionheader',
                            id: 'enabled',
                            title: lc('weather_data_to_show_on_main')
                        }
                    ];
                    return head
                        .concat(currentData.map(weatherDataRow))
                        .concat([
                            {
                                type: 'sectionheader',
                                id: 'disabled',
                                reorder: true,
                                title: lc('available_weather_data')
                            }
                        ])
                        .concat(disabledData.map(weatherDataRow));
                };
            case 'widgets':
                return async (page, updateItem) => {
                    if (WIDGETS) {
                        const { WIDGET_KINDS, WIDGET_NAMES, WidgetConfigManager } = await import('plugin-widgets');
                        const configs = WidgetConfigManager.getAllConfigs();
                        const items: any[] = [
                            {
                                id: 'widget_open_app_on_tap',
                                type: 'switch',
                                icon: 'mdi-open-in-app',
                                title: lc('widget_open_app_on_tap'),
                                value: WidgetConfigManager.getOpenAppOnWidgetTap()
                            },
                            {
                                id: 'widget_update_frequency',
                                icon: 'mdi-refresh',
                                title: lc('widget_update_frequency'),
                                description: lc('widget_update_frequency_description'),
                                rightValue: () => {
                                    const freq = WidgetConfigManager.getUpdateFrequency();
                                    DEV_LOG && console.log('widget_update_frequency right', freq);
                                    return freq < 60 ? `${freq} min` : freq === 60 ? '1 hour' : `${freq / 60} hours`;
                                }
                            },
                            {
                                id: 'update_all_widgets',
                                title: lc('update_all_widgets_now'),
                                description: ''
                            },
                            {
                                type: 'sectionheader',
                                title: lc('widget_kind_defaults')
                            }
                        ];

                        // Add per-kind default configurations
                        WIDGET_KINDS.forEach((widgetKind) => {
                            const displayName = WIDGET_NAMES[widgetKind] || widgetKind;
                            items.push({
                                id: 'configure_widget_kind',
                                widgetClass: widgetKind,
                                title: displayName,
                                description: lc('default_settings_for_kind')
                            });
                        });

                        // Add configured widget instances grouped by kind
                        WIDGET_KINDS.forEach((widgetKind) => {
                            const instanceIds = WidgetConfigManager.getInstancesOfKind(widgetKind);

                            if (instanceIds.length > 0) {
                                items.push({
                                    type: 'sectionheader',
                                    title: WIDGET_NAMES[widgetKind]
                                });

                                instanceIds.forEach((widgetId) => {
                                    const config = configs[widgetId];
                                    items.push({
                                        id: 'configure_widget',
                                        widgetId,
                                        widgetClass: widgetKind,
                                        title: `#${widgetId}`,
                                        description: config.locationName === 'current' ? lc('my_location') : config.locationName || ''
                                    });
                                });
                            }
                        });

                        if (Object.keys(configs).length === 0) {
                            items.push({
                                type: 'info',
                                title: lc('no_widgets_configured')
                            });
                        }

                        return items;
                    }
                    return [];
                };
            default:
                break;
        }
    }

    let nbDevModeTap = 0;
    let devModeClearTimer;
    function onTouch(item, event) {
        if (event.action !== 'down') {
            return;
        }
        nbDevModeTap += 1;
        if (devModeClearTimer) {
            clearTimeout(devModeClearTimer);
        }
        if (nbDevModeTap === 6) {
            const devMode = (networkService.devMode = !networkService.devMode);
            nbDevModeTap = 0;
            showSnack({ message: devMode ? 'devmode on' : 'devmode off' });
            refresh();
            return;
        }
        devModeClearTimer = setTimeout(() => {
            devModeClearTimer = null;
            nbDevModeTap = 0;
        }, 500);
    }

    async function refresh() {
        const newItems: SettingsItem[] = (await settingsOptions?.(page, updateItem)) || getDefaultItems();
        items = new ObservableArray(newItems);
    }
    function getDefaultItems() {
        const head: SettingsItem[] = [
                {
                    type: 'header',
                    title: lc('donate')
                },
                {
                    type: 'sectionheader',
                    title: lc('general')
                },
                {
                    id: 'sub_settings',
                    options: getSubSettings('appearance'),
                    icon: 'mdi-cards-outline',
                    description: () => lc('appearance_settings'),
                    title: lc('appearance')
                },
                {
                    id: 'sub_settings',
                    options: getSubSettings('locales'),
                    icon: 'mdi-translate',
                    description: () => lc('language_locale_settings'),
                    title: lc('language_locale')
                }
            ];
        return head
                .concat([
                    {
                        id: 'sub_settings',
                        title: lc('icons'),
                        modernValue: () => iconService.getPackName(),
                        description: lc('icons_settings'),
                        icon: 'mdi-weather-partly-cloudy',
                        options: getSubSettings('icons')
                    },
                    {
                        id: 'sub_settings',
                        title: lc('units'),
                        description: lc('units_settings'),
                        icon: 'mdi-temperature-celsius',
                        subSettingsOptions: 'units'
                    },
                    // modern: general, weather and about cards
                    ...(modern ? [{ type: 'sectionheader', title: lc('weather') }] : []),
                    {
                        id: 'sub_settings',
                        title: lc('providers'),
                        modernValue: () => lc('provider.' + getProviderType()),
                        description: lc('providers_settings'),
                        icon: 'mdi-cloud-circle',
                        options: getSubSettings('providers')
                    },
                    {
                        id: 'sub_settings',
                        title: lc('weather_data'),
                        modernValue: () => lc('shown_count', weatherDataService.currentWeatherData.length + weatherDataService.currentSmallWeatherData.length),
                        description: lc('weather_data_settings'),
                        reorderEnabled: true,
                        onReordered: (items) => {
                            const disabledPosition = items.findIndex((entry) => entry.id === 'disabled');
                            const enabledSmallPosition = items.findIndex((entry) => entry.id === 'enabled_small');
                            const enabledPosition = items.findIndex((entry) => entry.id === 'enabled');
                            weatherDataService.updateCurrentWeatherData(
                                [...items.slice(enabledPosition + 1, enabledSmallPosition)].map((entry) => entry.id),
                                [...items.slice(enabledSmallPosition + 1, disabledPosition)].map((entry) => entry.id)
                            );
                        },
                        icon: 'mdi-gauge',
                        options: getSubSettings('weather_data')
                    },
                    {
                        id: 'sub_settings',
                        title: lc('charts'),
                        description: lc('charts_settings'),
                        icon: 'mdi-chart-bar',
                        options: getSubSettings('charts')
                    },
                    {
                        id: 'sub_settings',
                        title: lc('hourly'),
                        description: lc('hourly_settings'),
                        reorderEnabled: true,
                        onReordered: (items) => {
                            DEV_LOG && console.log('onReordered hourly');
                            saveReorderedSection(items, 'enabled', 'disabled', SETTINGS_HOURLY_MAIN_DATA);
                        },
                        icon: 'mdi-clock-outline',
                        options: getSubSettings('hourly')
                    },
                    {
                        id: 'sub_settings',
                        title: lc('radar'),
                        description: lc('radar_settings'),
                        icon: 'mdi-radar',
                        options: getSubSettings('map')
                    },
                    {
                        id: 'sub_settings',
                        title: lc('geolocation'),
                        description: lc('geolocation_settings'),
                        icon: 'mdi-map-marker-circle',
                        options: getSubSettings('geolocation')
                    }
                ])
                .concat(
                    WIDGETS
                        ? [
                              {
                                  id: 'sub_settings',
                                  title: lc('widget_settings'),
                                  description: lc('widget_settings_desc'),
                                  icon: 'mdi-widgets',
                                  subSettingsOptions: 'widgets',
                                  options: getSubSettings('widgets')
                              }
                          ]
                        : []
                )
                .concat(
                    __ANDROID__
                        ? [
                              {
                                  id: 'sub_settings',
                                  title: lc('integrations'),
                                  description: lc('integrations_settings'),
                                  icon: 'mdi-link-variant',
                                  options: getSubSettings('integrations')
                              }
                          ]
                        : []
                )
                .concat(modern ? [{ type: 'sectionheader', title: lc('about') }] : [])
                .concat(
                    PLAY_STORE_BUILD || (WIDGETS && !PRODUCTION)
                        ? [
                              {
                                  id: 'sub_settings',
                                  icon: 'mdi-bug-outline',
                                  title: lc('debugging'),
                                  description: lc('debugging_settings_desc'),
                                  options: getSubSettings('debugging')
                              }
                          ]
                        : []
                )
                .concat([
                    {
                        id: 'third_party',
                        icon: 'mdi-information-outline',
                        // rightBtnIcon: 'mdi-chevron-right',
                        title: lc('third_parties'),
                        description: lc('list_used_third_parties')
                    }
                ])
                .concat(
                    SENTRY_ENABLED || !PRODUCTION
                        ? [
                              {
                                  id: 'feedback',
                                  icon: 'mdi-bullhorn',
                                  title: lc('send_feedback')
                              }
                          ]
                        : []
                )
                .concat(
                    PLAY_STORE_BUILD
                        ? [
                              //   {
                              //       id: 'share',
                              //       rightBtnIcon: 'mdi-chevron-right',
                              //       icon: 'mdi-share-variant',
                              //       title: lc('share_application')
                              //   },
                              {
                                  // modern: a tile icon like the other rows, no chevron
                                  type: modern ? undefined : 'rightIcon',
                                  icon: modern ? 'mdi-star-outline' : undefined,
                                  id: 'review',
                                  rightBtnIcon: 'mdi-chevron-right',
                                  title: lc('review_application')
                              }
                          ]
                        : []
                )

                .concat([
                    {
                        type: 'sectionheader',
                        title: lc('backup_restore')
                    },
                    {
                        id: 'export_settings',
                        icon: 'mdi-export',
                        title: lc('export_settings'),
                        description: lc('export_settings_desc')
                        // rightBtnIcon: 'mdi-chevron-right'
                    },
                    {
                        id: 'import_settings',
                        icon: 'mdi-import',
                        title: lc('import_settings'),
                        description: lc('import_settings_desc')
                        // rightBtnIcon: 'mdi-chevron-right'
                    }
                ]);
    }
    refresh();

    async function onLongPress(id, event) {
        try {
            switch (id) {
                case 'version':
                    if (SENTRY_ENABLED) {
                        throw new Error('test error');
                    }
            }
        } catch (error) {
            showError(error);
        }
    }
    function resetColor(item) {
        ApplicationSettings.remove(item.key);
        updateItem(item);
    }
    function updateItem(item, key = 'key') {
        const index = items.findIndex((it) => it[key] === item[key]);
        if (index !== -1) {
            items.setItem(index, item);
        }
    }
    let checkboxTapTimer;
    function clearCheckboxTimer() {
        if (checkboxTapTimer) {
            clearTimeout(checkboxTapTimer);
            checkboxTapTimer = null;
        }
    }
    async function onRightIconTap(item, event) {
        try {
            const needsUpdate = await item.onRightIconTap?.(item, event);
            if (needsUpdate) {
                updateItem(item);
            }
        } catch (error) {
            showError(error);
        }
    }
    async function onTap(item, event) {
        try {
            if (item.type === 'checkbox' || item.type === 'switch') {
                // we dont want duplicate events so let s timeout and see if we clicking diretly on the checkbox
                const row = event.object instanceof View ? event.object.parent : null;
                const checkboxView: CheckBox = row instanceof View ? row.getViewById('checkbox') : null;
                clearCheckboxTimer();
                checkboxTapTimer = setTimeout(() => {
                    checkboxView.checked = !checkboxView.checked;
                }, 10);
                return;
            } else if (item.type === 'reorder') {
                if (ignoreNextReorderTap) {
                    ignoreNextReorderTap = false;
                    return;
                }
                const position = items.indexOf(item);
                const disabledPosition = items.findIndex((entry) => entry.id === 'disabled');
                const enabledSmallPosition = items.findIndex((entry) => entry.id === 'enabled_small');
                const enabledPosition = items.findIndex((entry) => entry.id === 'enabled');
                if (position > disabledPosition) {
                    items.splice(position, 1);
                    if (enabledSmallPosition > -1) {
                        items.setItem(enabledSmallPosition - 1, items.getItem(enabledSmallPosition - 1));
                        items.splice(enabledSmallPosition, 0, item);
                    } else {
                        items.setItem(disabledPosition - 1, items.getItem(disabledPosition - 1));
                        items.splice(disabledPosition, 0, item);
                    }
                } else if (position > enabledPosition) {
                    items.splice(position, 1);
                    items.splice(disabledPosition, 0, item);
                    const nextItem = items.getItem(disabledPosition + 1);
                    if (nextItem) {
                        items.setItem(disabledPosition + 1, nextItem);
                    }
                }
                onReordered(items);
                return;
            }
            DEV_LOG && console.log('onTap', item.id);
            switch (item.id) {
                case 'sub_settings': {
                    const component = (await import('~/components/settings/Settings.svelte')).default;
                    navigate({
                        page: component,
                        props: {
                            title: item.title,
                            onReordered: item.onReordered,
                            reorderEnabled: item.reorderEnabled,
                            options: item.options,
                            subSettingsOptions: item.subSettingsOptions,
                            actionBarButtons: item.actionBarButtons?.() || []
                        }
                    });

                    break;
                }
                case 'font_scale':
                    const FontSizeSettingScreen = (await import('~/components/settings/FontSizeSettingScreen.svelte')).default;
                    navigate({ page: FontSizeSettingScreen });
                    break;
                case 'github':
                    openLink(GIT_URL);
                    break;
                case SETTINGS_LANGUAGE:
                    await selectLanguage();
                    break;
                case 'theme':
                    await selectTheme();
                    break;
                case 'color_theme':
                    await selectColorTheme();
                    break;
                case 'share':
                    await share({
                        message: GIT_URL
                    });
                    break;
                case 'review':
                    openLink(STORE_REVIEW_LINK);
                    break;
                case 'sponsor':
                    switch (item.type) {
                        case 'librepay':
                            openLink('https://liberapay.com/farfromrefuge');
                            break;
                        case 'patreon':
                            openLink('https://patreon.com/farfromrefuge');
                            break;

                        default:
                            if (__IOS__ && PLAY_STORE_BUILD) {
                                presentInAppSponsorBottomsheet();
                            } else {
                                // Apple wants us to use in-app purchase for donations => taking 30% ...
                                // so lets just open github and ask for love...
                                openLink(__IOS__ ? GIT_URL : SPONSOR_URL);
                            }
                            break;
                    }
                    break;
                case 'third_party':
                    const ThirdPartySoftwareBottomSheet = (await import('~/components/settings/ThirdPartySoftwareBottomSheet.svelte')).default;
                    showBottomSheet({
                        parent: this,
                        peekHeight: 400,
                        // skipCollapsedState: isLandscape(),
                        view: ThirdPartySoftwareBottomSheet
                    });
                    break;
                case 'widgets_gallery': {
                    const WidgetsGallery = (await import('~/components/settings/WidgetsGallery.svelte')).default;
                    navigate({ page: WidgetsGallery });
                    break;
                }
                case 'configure_widget_kind': {
                    if (WIDGETS) {
                        const ConfigWidget = (await import('~/components/settings/ConfigWidget.svelte')).default;
                        navigate({
                            page: ConfigWidget,
                            props: {
                                widgetClass: item.widgetClass,
                                widgetId: null,
                                modalMode: false,
                                isKindConfig: true
                            }
                        });
                    }
                    break;
                }
                case 'configure_widget': {
                    if (WIDGETS) {
                        const ConfigWidget = (await import('~/components/settings/ConfigWidget.svelte')).default;
                        navigate({
                            page: ConfigWidget,
                            props: {
                                widgetClass: item.widgetClass,
                                widgetId: item.widgetId,
                                modalMode: false,
                                isKindConfig: false
                            }
                        });
                    }
                    break;
                }
                case 'widget_update_frequency': {
                    if (WIDGETS) {
                        const { WidgetConfigManager } = await import('plugin-widgets');
                        const frequencyOptions = [15, 30, 60, 120, 240, 360, 720, 1440].map((mins) => ({
                            title: mins < 60 ? `${mins} min` : mins === 60 ? '1 hour' : `${mins / 60} hours`,
                            data: mins
                        }));
                        const currentFreq = WidgetConfigManager.getUpdateFrequency();
                        const result = await selectValue(frequencyOptions, currentFreq, {
                            title: lc('widget_update_frequency')
                        });
                        DEV_LOG && console.log('widget_update_frequency', result);
                        if (result !== undefined) {
                            WidgetConfigManager.setUpdateFrequency(result);
                            showSnack({ message: lc('widget_update_frequency_saved') });
                            updateItem(item, 'id');
                        }
                    }
                    break;
                }
                case 'widget_open_app_on_tap': {
                    if (WIDGETS) {
                        // import { WIDGET_KINDS, WIDGET_NAMES, WidgetConfigManager } from 'plugin-widgets';
                        const { WidgetConfigManager } = await import('plugin-widgets');

                        const frequencyOptions = [15, 30, 60, 120, 240, 360, 720, 1440].map((mins) => ({
                            title: mins < 60 ? `${mins} min` : mins === 60 ? '1 hour' : `${mins / 60} hours`,
                            data: mins
                        }));
                        const currentFreq = WidgetConfigManager.getUpdateFrequency();
                        const result = await selectValue(frequencyOptions, currentFreq, {
                            title: lc('widget_update_frequency')
                        });
                        DEV_LOG && console.log('widget_update_frequency', result);
                        if (result !== undefined) {
                            WidgetConfigManager.setUpdateFrequency(result);
                            showSnack({ message: lc('widget_update_frequency_saved') });
                            updateItem(item, 'id');
                        }
                    }
                    break;
                }
                case 'update_all_widgets': {
                    if (WIDGETS) {
                        try {
                            showSnack({ message: lc('updating_all_widgets') });
                            const { widgetService } = await import('plugin-widgets');
                            await widgetService.updateAllWidgets();
                        } catch (error) {
                            showError(error);
                        }
                    }
                    break;
                }
                case 'feedback': {
                    if (SENTRY_ENABLED || !PRODUCTION) {
                        const view = createView(ScrollView);
                        const stackLayout = createView(StackLayout, {});
                        const commentsTF = createView(TextView, {
                            hint: lc('comments'),
                            variant: 'outline',
                            margin: 10,
                            height: 150,
                            returnKeyType: 'done'
                        });
                        const emailTF = createView(TextField, {
                            hint: lc('email'),
                            variant: 'outline',
                            autocapitalizationType: 'none',
                            margin: 10,
                            autocorrect: false,
                            keyboardType: 'email',
                            returnKeyType: 'next'
                        });
                        const nameTF = createView(TextField, {
                            hint: lc('name'),
                            margin: 10,
                            variant: 'outline',
                            returnKeyType: 'next'
                        });
                        stackLayout.addChild(nameTF);
                        stackLayout.addChild(emailTF);
                        stackLayout.addChild(commentsTF);
                        view.content = stackLayout;
                        const result = await confirm({
                            title: lc('send_feedback'),
                            okButtonText: l('send'),
                            cancelButtonText: l('cancel'),
                            view
                        });
                        if (result && nameTF.text?.length && commentsTF.text?.length) {
                            const eventId = Sentry.captureMessage('User Feedback');

                            Sentry.captureUserFeedback({
                                event_id: eventId,
                                name: nameTF.text,
                                email: emailTF.text,
                                comments: commentsTF.text
                            });
                            Sentry.flush();
                            showSnack({ message: l('feedback_sent') });
                        }
                    } else {
                        openLink(GIT_URL + '/issues');
                    }
                    break;
                }
                case 'export_settings':
                    // if (__ANDROID__ && SDK_VERSION < 29) {
                    //     const permRes = await request('storage');
                    //     if (!isPermResultAuthorized(permRes)) {
                    //         throw new Error(lc('missing_storage_perm_settings'));
                    //     }
                    // }
                    const jsonStr = ApplicationSettings.getAllJSON();
                    if (jsonStr) {
                        try {
                            const data = JSON.parse(jsonStr);
                        } catch (error) {
                            throw new Error(lc('failed_to_export_settings'));
                        }
                        const result = await saveFile({
                            name: `${__APP_ID__}_settings_${dayjs().format('YYYY-MM-DD')}.json`,
                            data: jsonStr,
                            forceSAF: true
                        });
                        // if (!result) {
                        //     throw new Error(lc('failed_to_export_settings'));
                        // }
                        DEV_LOG && console.log('export_settings done', result, jsonStr);
                    }
                    break;
                case 'import_settings':
                    const result = await openFilePicker({
                        extensions: ['json'],

                        multipleSelection: false,
                        pickerMode: 0,
                        forceSAF: true
                    });
                    const filePath = result.files[0];
                    DEV_LOG && console.log('import_settings from file picker', filePath, filePath && File.exists(filePath));
                    if (filePath && File.exists(filePath)) {
                        showLoading();
                        const text = await File.fromPath(filePath).readText();
                        DEV_LOG && console.log('import_settings', text);
                        const json = JSON.parse(text);
                        const nativePref = ApplicationSettings.getNative();
                        if (__ANDROID__) {
                            const editor = nativePref.edit();
                            editor.clear();
                            Object.keys(json).forEach((key) => {
                                if (key.startsWith('_')) {
                                    return;
                                }
                                const value = json[key];
                                const type = typeof value;
                                switch (type) {
                                    case 'boolean':
                                        editor.putBoolean(key, value);
                                        break;
                                    case 'number':
                                        editor.putLong(key, java.lang.Double.doubleToRawLongBits(double(value)));
                                        break;
                                    case 'string':
                                        editor.putString(key, value);
                                        break;
                                }
                            });
                            editor.apply();
                        } else {
                            const userDefaults: NSUserDefaults = nativePref;
                            const domain = NSBundle.mainBundle.bundleIdentifier;
                            userDefaults.removePersistentDomainForName(domain);
                            Object.keys(json).forEach((key) => {
                                if (key.startsWith('_')) {
                                    return;
                                }
                                const value = json[key];
                                const type = typeof value;
                                switch (type) {
                                    case 'boolean':
                                        userDefaults.setBoolForKey(value, key);
                                        break;
                                    case 'number':
                                        userDefaults.setDoubleForKey(value, key);
                                        break;
                                    case 'string':
                                        userDefaults.setObjectForKey(value, key);
                                        break;
                                }
                            });
                        }
                        await hideLoading();
                        confirmRestartApp();
                    }
                    break;
                case 'store_setting':
                case 'setting': {
                    if (item.type === 'prompt') {
                        const result = await prompt({
                            title: getTitle(item),
                            message: item.useHTML ? item.description : item.full_description || item.description,
                            okButtonText: l('save'),
                            cancelButtonText: l('cancel'),
                            neutralButtonText: item.onClear ? l('clear_action') : undefined,
                            textFieldProperties: item.textFieldProperties,
                            autoFocus: true,
                            defaultText: typeof item.rightValue === 'function' ? item.rightValue() : typeof item.default === 'function' ? item.default() : item.default,
                            view: item.useHTML
                                ? createView(
                                      Label,
                                      {
                                          padding: '10 20 0 20',
                                          textWrap: true,
                                          color: new Color(colorOnSurfaceVariant),
                                          html: item.full_description || item.description
                                      },
                                      item.onLinkTap
                                          ? {
                                                linkTap: item.onLinkTap
                                            }
                                          : undefined
                                  )
                                : undefined
                        });
                        Utils.dismissSoftInput();
                        const outcome = promptOutcome(result);
                        if (outcome === PromptOutcome.Clear) {
                            item.onClear();
                            updateItem(item);
                        } else if (outcome === PromptOutcome.Save) {
                            if (item.id === 'store_setting') {
                                const store = item.store || getStoreSetting(item.storeKey, item.storeDefault);
                                if (item.valueType === 'string') {
                                    store[item.key] = result.text;
                                } else {
                                    store[item.key] = parseInt(result.text, 10);
                                }
                                ApplicationSettings.setString(item.storeKey, JSON.stringify(store));
                            } else {
                                if (item.valueType === 'string') {
                                    ApplicationSettings.setString(item.key, result.text);
                                } else {
                                    ApplicationSettings.setNumber(item.key, parseInt(result.text, 10));
                                }
                            }
                            updateItem(item);
                        }
                    } else if (item.type === 'color') {
                        const newColor = await pickColor(item.currentColor() || defaultSectionColor, { alpha: item.alpha !== false });
                        if (newColor) {
                            ApplicationSettings.setString(item.key, newColor.hex);
                            updateItem(item);
                        }
                    } else if (item.type === 'slider') {
                        await showSliderPopover({
                            anchor: event.object,
                            value: (item.currentValue || item.rightValue)?.(),
                            ...item,
                            onChange(value) {
                                if (item.transformValue) {
                                    value = item.transformValue(value, item);
                                } else {
                                    value = Math.round(value / item.step) * item.step;
                                }
                                if (item.id === 'store_setting') {
                                    const store = getStoreSetting(item.storeKey, item.storeDefault);
                                    if (item.valueType === 'string') {
                                        store[item.key] = value + '';
                                    } else {
                                        store[item.key] = value;
                                    }
                                    ApplicationSettings.setString(item.storeKey, JSON.stringify(store));
                                } else {
                                    if (item.valueType === 'string') {
                                        ApplicationSettings.setString(item.key, value + '');
                                    } else {
                                        ApplicationSettings.setNumber(item.key, value);
                                    }
                                }
                                updateItem(item);
                            }
                        });
                    } else {
                        const result = await selectValue(
                            item.values.map((option) => ({
                                name: option.title || option.name,
                                subtitle: option.subtitle,
                                data: option.value
                            })),
                            (item.currentValue || item.rightValue)?.(),
                            {
                                title: item.title,
                                message: item.full_description
                            }
                        );
                        if (result !== undefined) {
                            if (item.onResult) {
                                item.onResult(result.data);
                            } else {
                                if (item.id === 'store_setting') {
                                    const store = item.store || getStoreSetting(item.storeKey, item.storeDefault);
                                    if (item.valueType === 'string') {
                                        store[item.key] = result;
                                    } else {
                                        store[item.key] = parseInt(result, 10);
                                    }
                                    ApplicationSettings.setString(item.storeKey, JSON.stringify(store));
                                } else {
                                    if (item.valueType === 'string') {
                                        ApplicationSettings.setString(item.key, result);
                                    } else {
                                        ApplicationSettings.setNumber(item.key, parseInt(result, 10));
                                    }
                                }
                                updateItem(item);
                            }
                        }
                    }

                    break;
                }
                default: {
                    const needsUpdate = await item.onTap?.(item, event);
                    if (needsUpdate) {
                        updateItem(item);
                    }
                    break;
                }
            }
        } catch (err) {
            showError(err);
        } finally {
            hideLoading();
        }
    }
    onLanguageChanged(refresh);

    // reorderable weather data rows, with the data icon (and its modern color). The moon icon depends on the day
    const MOON_DATA_ICON = { fontFamily: 'wi', icon: 'wi-moon-waxing-crescent-4' };
    function weatherDataRow(key: string) {
        const style = $designStyle;
        return {
            id: key,
            reorder: true,
            type: 'reorder',
            title: getWeatherDataTitle(key),
            dataIcon: styledDataIcon(style, key === WeatherProps.moon ? MOON_DATA_ICON : getWeatherDataIcon(key)),
            dataIconColor: style === 'modern' ? modernDataColor(key) : undefined
        };
    }
    // modern: navigation rows have no description, only their current value (a chip) when short
    function rowItem(item) {
        // navigation rows and rows whose description is their current value
        if (modern && (item.id === 'sub_settings' || item.modernValue || (item.icon && !item.type))) {
            return { ...item, title: getTitle(item), subtitle: null, rightValue: item.modernValue ?? item.rightValue };
        }
        return { ...item, title: getTitle(item), subtitle: getDescription(item) };
    }
    // modern: the rows between section headers are drawn as one card
    function rowGroupPosition(item) {
        if (!modern || !items) {
            return null;
        }
        return groupPosition(items.indexOf(item), items.length, (index) => items.getItem(index)?.type) ?? null;
    }
    function selectTemplate(item, index, items) {
        if (item.type) {
            if (item.type === 'prompt' || item.type === 'slider') {
                return item.icon ? 'defaultIcon' : 'default';
            }
            // one template per layout: no conditional blocks inside the templates
            if ((item.type === 'switch' || item.type === 'checkbox') && item.icon) {
                return item.type + 'Icon';
            }
            return item.type;
        }
        if (item.icon) {
            return 'leftIcon';
        }
        return 'default';
    }

    let ignoreNextOnCheckBoxChange = false;
    async function onCheckBox(item, event) {
        if (ignoreNextOnCheckBoxChange || item.value === event.value) {
            return;
        }
        const value = event.value;
        item.value = value;
        clearCheckboxTimer();
        try {
            ignoreNextOnCheckBoxChange = true;
            switch (item.id) {
                case SETTINGS_ENABLE_CRASH_REPORT: {
                    ApplicationSettings.setBoolean(item.key || item.id, value);
                    if (value) {
                        startSentry();
                    } else {
                        stopSentry();
                    }
                    break;
                }
                case 'gadgetbridge_enabled':
                    ApplicationSettings.setBoolean(item.id, value);
                    if (__ANDROID__) {
                        gadgetbridgeService.setEnabled(value);
                        showSnack({ message: value ? lc('gadgetbridge_enabled_msg') : lc('gadgetbridge_disabled_msg') });
                    }
                    break;
                case 'widget_open_app_on_tap':
                    if (WIDGETS && __ANDROID__) {
                        const { WidgetConfigManager } = await import('plugin-widgets');
                        WidgetConfigManager.setOpenAppOnWidgetTap(value);
                    }
                    break;
                default:
                    ApplicationSettings.setBoolean(item.key || item.id, value);
                    break;
            }
        } catch (error) {
            showError(error);
        } finally {
            ignoreNextOnCheckBoxChange = false;
        }
    }
    function refreshCollectionView() {
        collectionView?.nativeView?.refresh();
    }
    function refreshCollectionViewVisibleItems() {
        collectionView?.nativeView?.refreshVisibleItems();
    }
    onFontScaleChanged(refreshCollectionViewVisibleItems);
    onThemeChanged(refreshCollectionView);
    onUnitsChanged(() => {
        if (subSettingsOptions === 'units') {
            refreshCollectionView();
        }
    });
    let ignoreNextReorderTap = false;

    async function onItemReordered(event) {
        try {
            if (__IOS__) {
                ignoreNextReorderTap = true;
            }
            onReordered(items);
            // the rows keep the card position (first, middle, last) they had before the move
            setTimeout(refreshCollectionViewVisibleItems, 0);
        } catch (error) {
            showError(error);
        }
    }
    function onItemReorderStarting(event) {
        event.returnValue = event.item.reorder === true && event.item.id !== 'disabled';
    }
    function onItemReorderCheck(event) {
        event.returnValue = event.item.reorder;
    }

    function startReordering(item, event: TouchGestureEventData) {
        if (event.action === 'down') {
            ignoreNextReorderTap = false;
            const index = items.indexOf(item);
            // the collection view is typed with the Pointer of @akylas/nativescript
            collectionView.nativeView.startDragging(index, event.getActivePointers()[0] as any);
        }
    }
</script>

<page bind:this={page} id={title || $slc('settings.title')} actionBarHidden={true} onloaded={onPageLoaded}>
    <gridlayout class="pageContent" rows="auto,*">
        <CollectionViewList
            bind:element={collectionView}
            accessibilityValue="settingsCV"
            itemTemplateSelector={selectTemplate}
            {items}
            {reorderEnabled}
            row={1}
            android:paddingBottom={windowInsetBottom}
            onitemReordered={onItemReordered}
            onitemReorderCheck={onItemReorderCheck}
            onitemReorderStarting={onItemReorderStarting}>
            {#snippet template_header({ item })}
                {#if modern}
                    <stacklayout>
                        <gridlayout class="modernCard" columns="auto,*" marginTop={10} padding="12 14" rippleColor={MODERN_DONATE_COLOR} ontap={(event) => onTap({ id: 'sponsor' }, event)}>
                            <label class="modernTile" color={MODERN_DONATE_COLOR} text="mdi-heart" verticalAlignment="center" verticalTextAlignment="center" />
                            <label class="modernTitle" col={1} marginLeft={12} text={item.title} textWrap={true} verticalAlignment="center" />
                        </gridlayout>
                        <label
                            class="modernSubtitle"
                            horizontalAlignment="center"
                            marginTop={6}
                            text={'OSS Weather ' + version}
                            onlongPress={(event) => onLongPress('version', event)}
                            ontouch={(event) => onTouch(item, event)} />
                    </stacklayout>
                {:else}
                    <gridlayout rows="auto,auto">
                        <gridlayout columns="*,auto,auto" margin="10 16 0 16">
                            <stacklayout
                                backgroundColor="#ea4bae"
                                borderRadius={10}
                                orientation="horizontal"
                                padding={10}
                                rippleColor="white"
                                verticalAlignment="center"
                                ontap={(event) => onTap({ id: 'sponsor' }, event)}>
                                <label color="white" fontFamily={$fonts.mdi} fontSize={26} marginRight={10} text="mdi-heart" verticalAlignment="center" />
                                <label color="white" fontSize={12 * $fontScale} text={item.title} textWrap={true} verticalAlignment="center" />
                            </stacklayout>
                            {#if __ANDROID__}
                                <image
                                    borderRadius={6}
                                    col={1}
                                    height={40}
                                    margin="0 10 0 10"
                                    rippleColor="white"
                                    src="~/assets/images/librepay.png"
                                    verticalAlignment="center"
                                    ontap={(event) => onTap({ id: 'sponsor', type: 'librepay' }, event)} />
                                <image
                                    borderRadius={6}
                                    col={2}
                                    height={40}
                                    rippleColor="#f96754"
                                    src="~/assets/images/patreon.png"
                                    ontap={(event) => onTap({ id: 'sponsor', type: 'patreon' }, event)} />
                            {/if}
                        </gridlayout>

                        <stacklayout horizontalAlignment="center" marginBottom={0} marginTop={20} row={1} verticalAlignment="center">
                            <absolutelayout backgroundColor={iconColor} borderRadius="50%" height={50} horizontalAlignment="center" width={50} />
                            <label fontSize={13 * $fontScale} marginTop={4} text={version} onlongPress={(event) => onLongPress('version', event)} ontouch={(event) => onTouch(item, event)} />
                        </stacklayout>
                    </gridlayout>
                {/if}
            {/snippet}
            {#snippet template_sectionheader({ item })}
                <label class="sectionHeader" {...item.additionalProps || {}} text={item.title} />
            {/snippet}
            {#snippet template_switch({ item })}
                <ListItemAutoSize groupPosition={rowGroupPosition(item)} item={rowItem(item)} ontap={(event) => onTap(item, event)}>
                    <switch id="checkbox" checked={item.value} col={1} marginLeft={10} verticalAlignment="center" onloaded={styleModernSwitch} oncheckedChange={(event) => onCheckBox(item, event)} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_switchIcon({ item })}
                <ListItemAutoSize columns="auto,*,auto" groupPosition={rowGroupPosition(item)} item={rowItem(item)} mainCol={1} ontap={(event) => onTap(item, event)}>
                    <SettingsRowIcon col={0} color={MODERN_ICON_COLORS[item.icon]} icon={item.icon} {modern} />
                    <switch id="checkbox" checked={item.value} col={2} marginLeft={10} verticalAlignment="center" onloaded={styleModernSwitch} oncheckedChange={(event) => onCheckBox(item, event)} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_color({ item })}
                <ListItemAutoSize
                    columns="auto,*,auto"
                    groupPosition={rowGroupPosition(item)}
                    item={rowItem(item)}
                    mainCol={1}
                    onLongPress={() => resetColor(item)}
                    showBottomLine={false}
                    ontap={(event) => onTap(item, event)}>
                    <SettingsRowIcon col={0} color={MODERN_ICON_COLORS[item.icon]} icon={item.icon} {modern} />
                    <absolutelayout
                        col={2}
                        backgroundColor={item.currentColor() || defaultSectionColor}
                        borderColor={colorOnBackground}
                        borderRadius="50%"
                        borderWidth={1}
                        height={26}
                        marginLeft={10}
                        verticalAlignment="center"
                        width={26} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_checkbox({ item })}
                <ListItemAutoSize groupPosition={rowGroupPosition(item)} item={rowItem(item)} ontap={(event) => onTap(item, event)}>
                    <checkbox id="checkbox" checked={item.value} col={1} oncheckedChange={(event) => onCheckBox(item, event)} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_checkboxIcon({ item })}
                <ListItemAutoSize columns="auto,*,auto" groupPosition={rowGroupPosition(item)} item={rowItem(item)} mainCol={1} ontap={(event) => onTap(item, event)}>
                    <SettingsRowIcon col={0} color={MODERN_ICON_COLORS[item.icon]} icon={item.icon} {modern} />
                    <checkbox id="checkbox" checked={item.value} col={2} oncheckedChange={(event) => onCheckBox(item, event)} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_rightIcon({ item })}
                <ListItemAutoSize groupPosition={rowGroupPosition(item)} item={rowItem(item)} showBottomLine={false} ontap={(event) => onTap(item, event)}>
                    <IconButton col={1} text={item.rightBtnIcon} ontap={(event) => onRightIconTap(item, event)} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_reorder({ item })}
                <ListItemAutoSize columns="auto,*,auto" groupPosition={rowGroupPosition(item)} item={rowItem(item)} mainCol={1} showBottomLine={false} ontap={(event) => onTap(item, event)}>
                    {#if item.dataIcon}
                        <label
                            class={modern ? 'modernTile themedIcon' : 'themedIcon'}
                            col={0}
                            color={item.dataIconColor}
                            fontFamily={$fonts[item.dataIcon.fontFamily]}
                            fontSize={modern ? 20 : 22}
                            marginRight={12}
                            text={item.dataIcon.icon}
                            textAlignment="center"
                            verticalAlignment="center"
                            verticalTextAlignment="center"
                            width={modern ? 38 : 30} />
                    {/if}
                    <label
                        col={2}
                        color={modern ? colorOnSurfaceVariant : undefined}
                        fontFamily={$fonts.mdi}
                        fontSize={modern ? 20 : 24}
                        padding={4}
                        text={modern ? 'mdi-drag-horizontal' : 'mdi-dots-grid'}
                        verticalAlignment="center"
                        ontouch={(event) => startReordering(item, event)} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_leftIcon({ item })}
                <ListItemAutoSize columns="auto,*,auto" groupPosition={rowGroupPosition(item)} item={rowItem(item)} mainCol={1} showBottomLine={false} ontap={(event) => onTap(item, event)}>
                    {#if modern}
                        <label
                            class="modernTile themedIcon"
                            col={0}
                            color={MODERN_ICON_COLORS[item.icon]}
                            marginRight={12}
                            text={item.icon}
                            verticalAlignment="center"
                            verticalTextAlignment="center" />
                    {:else}
                        <label class="themedIcon" col={0} fontFamily={$fonts.mdi} fontSize={24} padding="0 10 0 0" text={item.icon} verticalAlignment="center" />
                    {/if}
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_image({ item })}
                <ListItemAutoSize groupPosition={rowGroupPosition(item)} item={rowItem(item)} showBottomLine={false} ontap={(event) => onTap(item, event)}>
                    <image col={1} height={45} src={item.image()} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet template_segmented({ item })}
                <gridlayout class={groupRowClass(rowGroupPosition(item))} padding="10 14">
                    <gridlayout class="modernSegmented" columns={item.segments.map(() => '*').join(',')}>
                        {#each item.segments as segment, index (segment.value)}
                            <label
                                class={segment.value === item.current() ? 'modernSegment modernSegmentSelected' : 'modernSegment'}
                                col={index}
                                text={segment.title}
                                ontap={() => {
                                    ApplicationSettings.setString(item.id, segment.value);
                                    updateItem(item, 'id');
                                }} />
                        {/each}
                    </gridlayout>
                </gridlayout>
            {/snippet}
            {#snippet template_info({ item })}
                <label color={colorOnSurfaceVariant} fontSize={14} margin="16" text={item.title} textWrap={true} />
            {/snippet}
            {#snippet template_defaultIcon({ item })}
                <ListItemAutoSize columns="auto,*,auto" groupPosition={rowGroupPosition(item)} item={rowItem(item)} mainCol={1} showBottomLine={false} ontap={(event) => onTap(item, event)}>
                    <SettingsRowIcon col={0} color={MODERN_ICON_COLORS[item.icon]} icon={item.icon} {modern} />
                </ListItemAutoSize>
            {/snippet}
            {#snippet children({ item })}
                <ListItemAutoSize groupPosition={rowGroupPosition(item)} item={rowItem(item)} showBottomLine={false} ontap={(event) => onTap(item, event)}></ListItemAutoSize>
            {/snippet}
        </CollectionViewList>
        <CActionBar canGoBack title={title || $slc('settings.title')}>
            {#each actionBarButtons as button (button.id)}
                <mdbutton class="actionBarButton" text={button.icon} variant="text" ontap={(event) => onTap({ id: button.id }, event)} />
            {/each}
        </CActionBar>
    </gridlayout>
</page>
