<script lang="ts">
    import { titlecase } from '@nativescript-community/l';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { VerticalPosition } from '@nativescript-community/ui-popover';
    import { closePopover } from '@nativescript-community/ui-popover/svelte5';
    import { AWebView, type ShouldOverrideUrlLoadEventData } from '@nativescript-community/ui-webview';
    import { ApplicationSettings } from '@nativescript/core';
    import { debounce } from '@nativescript/core/utils';
    import { showError } from '@shared/utils/showError';
    import CActionBar from '~/components/common/CActionBar.svelte';

    import { lang, lc } from '~/helpers/locale';
    import { currentTheme, onThemeChanged } from '~/helpers/theme';
    import { networkService } from '~/services/api';
    import {
        LIBREWXR_COLORS,
        LIBREWXR_COLOR_SCHEMES,
        LIBREWXR_LAYER,
        LIBREWXR_LAYERS,
        LIBREWXR_URL,
        SETTINGS_LIBREWXR_COLORS,
        SETTINGS_LIBREWXR_LAYER,
        SETTINGS_LIBREWXR_URL,
        SETTINGS_WEATHER_MAP_SOURCE,
        WEATHER_MAP_SOURCE,
        isLibreWXRSource
    } from '~/services/providers/librewxr';
    import {
        MaptilerProvider,
        SETTINGS_WEATHER_MAP_ANIMATION_SPEED,
        SETTINGS_WEATHER_MAP_COLORS,
        SETTINGS_WEATHER_MAP_CUSTOM_TILE_SOURCE,
        SETTINGS_WEATHER_MAP_LAYER,
        SETTINGS_WEATHER_MAP_LAYER_OPACITY,
        SETTINGS_WEATHER_MAP_MAX_TIME_SPAN,
        SETTINGS_WEATHER_MAP_SHOW_HISTORY,
        SETTINGS_WEATHER_MAP_SHOW_SNOW,
        SETTINGS_WEATHER_MAP_TIME_INTERVAL,
        WEATHER_MAP_ANIMATION_SPEED,
        WEATHER_MAP_COLORS,
        WEATHER_MAP_COLOR_SCHEMES,
        WEATHER_MAP_LAYER,
        WEATHER_MAP_LAYERS,
        WEATHER_MAP_LAYER_OPACITY,
        WEATHER_MAP_SHOW_SNOW,
        getLayerTitle
    } from '~/services/providers/maptiler';
    import { queryString } from '~/utils/http';
    import { hideLoading, openLink, showPopoverMenu } from '~/utils/ui';
    import { designStyle, fontScale, fonts, screenWidthDips, windowInset } from '~/variables';
    import { untrack } from 'svelte';

    const { focusPos }: { focusPos: { lat: number; lon: number } } = $props();
    let webView: NativeViewElementNode<AWebView>;
    let url = $state('~/assets/map/index.html');
    let zoom = 6;
    const customSource = ApplicationSettings.getString(SETTINGS_WEATHER_MAP_CUSTOM_TILE_SOURCE, undefined);
    let mapCenter = untrack(() => focusPos);
    let animated = true;
    const isLibreWXR = isLibreWXRSource();
    let colors = isLibreWXR ? LIBREWXR_COLORS + '' : WEATHER_MAP_COLORS;
    try {
        colors = isLibreWXR ? ApplicationSettings.getNumber(SETTINGS_LIBREWXR_COLORS, LIBREWXR_COLORS) + '' : ApplicationSettings.getString(SETTINGS_WEATHER_MAP_COLORS, WEATHER_MAP_COLORS);
    } catch (error) {
        // we moved from number to string...
        ApplicationSettings.remove(SETTINGS_WEATHER_MAP_COLORS);
    }
    let layer = $state(isLibreWXR ? ApplicationSettings.getString(SETTINGS_LIBREWXR_LAYER, LIBREWXR_LAYER) : ApplicationSettings.getString(SETTINGS_WEATHER_MAP_LAYER, WEATHER_MAP_LAYER));
    function updateUrl() {
        url = queryString(
            {
                apiKey: MaptilerProvider.apiKey,
                mapSource: ApplicationSettings.getString(SETTINGS_WEATHER_MAP_SOURCE, WEATHER_MAP_SOURCE),
                librewxrUrl: encodeURIComponent(ApplicationSettings.getString(SETTINGS_LIBREWXR_URL, LIBREWXR_URL)),
                snow: ApplicationSettings.getBoolean(SETTINGS_WEATHER_MAP_SHOW_SNOW, WEATHER_MAP_SHOW_SNOW),
                forecastLabel: encodeURIComponent(lc('forecast')),
                zoom,
                animated,
                animationSpeed: ApplicationSettings.getNumber(SETTINGS_WEATHER_MAP_ANIMATION_SPEED, WEATHER_MAP_ANIMATION_SPEED),
                colors,
                position: `${focusPos.lat},${focusPos.lon}`,
                mapCenter: `${mapCenter.lat},${mapCenter.lon}`,
                timeInterval: ApplicationSettings.getNumber(SETTINGS_WEATHER_MAP_TIME_INTERVAL, 30),
                lang,
                hideAttribution: networkService.devMode,
                layer,
                opacity: ApplicationSettings.getNumber(SETTINGS_WEATHER_MAP_LAYER_OPACITY, WEATHER_MAP_LAYER_OPACITY),
                dark: $currentTheme,
                modern: $designStyle === 'modern',
                maxTimeSpan: ApplicationSettings.getNumber(SETTINGS_WEATHER_MAP_MAX_TIME_SPAN, 0),
                showHistory: ApplicationSettings.getBoolean(SETTINGS_WEATHER_MAP_SHOW_HISTORY, true),
                source: customSource ? encodeURIComponent(customSource) : undefined
            },
            '~/assets/map/index.html'
        );
        DEV_LOG && console.log('updateUrl', url);

        // url = `~/assets/map/index.html?apiKey=${MaptilerProvider.apiKey}&zoom=${zoom}&animated=${animated}&animationSpeed=${animationSpeed}&colors=${colors}&position=${focusPos.lat},${focusPos.lon}&mapCenter=${mapCenter.lat},${mapCenter.lon}&timeInterval=${timeInterval}&lang=${lang}&hideAttribution=${networkService.devMode}&layer=${layer}&opacity=${layerOpacity}&dark=${$currentTheme}${customSource ? `&source=${encodeURIComponent(customSource)}` : ''}`;
    }

    onThemeChanged(updateUrl);

    updateUrl();
    const consoleEnabled = !PRODUCTION;

    function callJSFunction<T>(method: string, ...args) {
        // DEV_LOG && console.log('callJSFunction', method, `${method}(${args ? args.map((arg) => (typeof arg === 'string' ? `"${arg}"` : arg)).join(',') : ''})`);
        const nView = webView?.nativeView;
        if (!nView) {
            return;
        }
        try {
            return nView.executeJavaScript<T>(`${method}(${args ? args.map((arg) => (typeof arg === 'string' ? `"${arg}"` : arg)).join(',') : ''})`);
        } catch (err) {
            showError(err);
        }
    }

    async function seletMapColors(event) {
        const values = isLibreWXR
            ? LIBREWXR_COLOR_SCHEMES.map((scheme) => ({ name: scheme.title, data: scheme.value + '' }))
            : WEATHER_MAP_COLOR_SCHEMES.map((scheme) => ({ name: titlecase(scheme.replaceAll('_', ' ').toLowerCase()), data: scheme }));
        const currentValue = colors;
        let selectedIndex = -1;
        const options = values.map((entry, index) => {
            const selected = currentValue === entry.data;
            if (selected) {
                selectedIndex = index;
            }
            return {
                name: entry.name,
                data: entry.data,
                boxType: 'circle',
                type: 'checkbox',
                value: selected
            };
        });
        const result = await showPopoverMenu({
            options,
            anchor: event.object,
            vertPos: VerticalPosition.BELOW,
            props: {
                width: 300 * $fontScale,
                async onCheckBox(item) {
                    closePopover();
                    if (item !== undefined) {
                        colors = item.data;
                        await saveCurrentMapParameters();
                        updateUrl();
                        if (isLibreWXR) {
                            ApplicationSettings.setNumber(SETTINGS_LIBREWXR_COLORS, parseInt(item.data, 10));
                        } else {
                            ApplicationSettings.setString(SETTINGS_WEATHER_MAP_COLORS, item.data);
                        }
                    }
                },
                selectedIndex
            }
        });
    }

    async function selectLayer(event) {
        const values = isLibreWXR ? LIBREWXR_LAYERS : WEATHER_MAP_LAYERS;
        const currentValue = layer;
        let selectedIndex = -1;
        const options = values.map((value, index) => {
            const selected = currentValue === value;
            if (selected) {
                selectedIndex = index;
            }
            return {
                name: getLayerTitle(value),
                data: value,
                boxType: 'circle',
                type: 'checkbox',
                value: selected
            };
        });
        const result = await showPopoverMenu({
            options,
            anchor: event.object,
            vertPos: VerticalPosition.BELOW,
            props: {
                width: 300 * $fontScale,
                async onCheckBox(item) {
                    closePopover();
                    if (item !== undefined) {
                        layer = item.data;
                        await saveCurrentMapParameters();
                        updateUrl();
                        ApplicationSettings.setString(isLibreWXR ? SETTINGS_LIBREWXR_LAYER : SETTINGS_WEATHER_MAP_LAYER, item.data);
                    }
                },
                selectedIndex
            }
        });
    }

    async function saveCurrentMapParameters() {
        if (webView?.nativeView) {
            const parameters = await callJSFunction<any>('getParameters');
            zoom = parameters.zoom;
            mapCenter = { lat: parameters.mapCenter.lat, lon: parameters.mapCenter.lng };
            animated = parameters.animated;
            // { zoom } = JSON.parse(parameters);
        }
    }

    async function showOptions(event) {
        try {
            // timeInterval is only read from the url: reload once the slider settles
            const reloadMap = debounce(async () => {
                await saveCurrentMapParameters();
                updateUrl();
            }, 500);
            const options = [
                {
                    type: 'slider',
                    icon: 'mdi-clock-outline',
                    id: SETTINGS_WEATHER_MAP_TIME_INTERVAL,
                    title: lc('radar_time_interval'),
                    value: ApplicationSettings.getNumber(SETTINGS_WEATHER_MAP_TIME_INTERVAL, 30),
                    // radar frames are 10 min apart with ~60 min of forecast: other values give no extra frames
                    min: 10,
                    max: 60,
                    step: 10,
                    valueFormatter: (value) => (Math.round(value / 10) * 10).toFixed(),
                    transformValue: (value) => Math.round(value / 10) * 10
                },
                {
                    type: 'slider',
                    icon: 'mdi-animation',
                    id: SETTINGS_WEATHER_MAP_ANIMATION_SPEED,
                    title: lc('animation_speed'),
                    value: WEATHER_MAP_ANIMATION_SPEED / ApplicationSettings.getNumber(SETTINGS_WEATHER_MAP_ANIMATION_SPEED, WEATHER_MAP_ANIMATION_SPEED),
                    min: 0.1,
                    max: 2,
                    valueFormatter: (value) => value.toFixed(2),
                    transformValue: (value) => Math.round(WEATHER_MAP_ANIMATION_SPEED / value)
                },
                {
                    type: 'slider',
                    icon: 'mdi-opacity',
                    id: SETTINGS_WEATHER_MAP_LAYER_OPACITY,
                    title: lc('layer_opacity'),
                    value: ApplicationSettings.getNumber(SETTINGS_WEATHER_MAP_LAYER_OPACITY, WEATHER_MAP_LAYER_OPACITY),
                    min: 0,
                    max: 1,
                    valueFormatter: (value) => value.toFixed(2),
                    transformValue: (value) => value
                },
                ...(isLibreWXR
                    ? [
                          {
                              type: 'switch',
                              icon: 'mdi-snowflake',
                              id: SETTINGS_WEATHER_MAP_SHOW_SNOW,
                              title: lc('show_snow'),
                              value: ApplicationSettings.getBoolean(SETTINGS_WEATHER_MAP_SHOW_SNOW, WEATHER_MAP_SHOW_SNOW)
                          }
                      ]
                    : [])
                // {
                //     icon: 'mdi-information-outline',
                //     id: 'about',
                //     text: l('about')
                // }
            ];

            await showPopoverMenu({
                options,
                anchor: event.object,
                vertPos: VerticalPosition.BELOW,
                props: {
                    height: 'auto',
                    estimatedItemSize: false,
                    autoSize: true,
                    isScrollEnabled: false,
                    width: screenWidthDips * 0.7,
                    autoSizeListItem: true
                },
                onCheckBox: async (item, value, event) => {
                    ApplicationSettings.setBoolean(item.key || item.id, value);
                    await saveCurrentMapParameters();
                    updateUrl();
                },
                onChange: debounce(async (item, value) => {
                    if (item.transformValue) {
                        value = item.transformValue(value, item);
                    } else {
                        value = Math.round(value / item.step) * item.step;
                    }
                    try {
                        switch (item.id) {
                            case SETTINGS_WEATHER_MAP_TIME_INTERVAL:
                                if (value !== ApplicationSettings.getNumber(SETTINGS_WEATHER_MAP_TIME_INTERVAL, 30)) {
                                    ApplicationSettings.setNumber(SETTINGS_WEATHER_MAP_TIME_INTERVAL, value);
                                    reloadMap();
                                }
                                break;

                            case SETTINGS_WEATHER_MAP_ANIMATION_SPEED:
                                ApplicationSettings.setNumber(SETTINGS_WEATHER_MAP_ANIMATION_SPEED, value);

                                callJSFunction<any>('updateOption', 'animationSpeed', value);
                                break;

                            case SETTINGS_WEATHER_MAP_LAYER_OPACITY:
                                ApplicationSettings.setNumber(SETTINGS_WEATHER_MAP_LAYER_OPACITY, value);
                                callJSFunction<any>('updateOption', 'layerOpacity', value);
                                break;

                            default:
                                break;
                        }
                    } catch (error) {
                        showError(error);
                    }
                }, 100),
                onClose: async (item) => {
                    try {
                        if (item) {
                            switch (item.id) {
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
    function shouldOverrideUrlLoading(event: ShouldOverrideUrlLoadEventData) {
        if (/http(s):\/\//.test(event.url)) {
            event.cancel = true;
            openLink(event.url);
        }
    }
</script>

<page actionBarHidden={true}>
    <gridlayout class="pageContent" rows="auto,*" android:paddingBottom={$windowInset.bottom}>
        {#if $designStyle === 'modern'}
            <CActionBar title={lc('weather_map')} />
        {:else}
            <CActionBar title={lc('weather_map')}>
                <mdbutton class="actionBarButton" text="mdi-palette" variant="text" verticalAlignment="middle" ontap={seletMapColors} />
                <mdbutton class="actionBarButton" text="mdi-layers-triple" variant="text" verticalAlignment="middle" ontap={selectLayer} />
                <mdbutton class="actionBarButton" text="mdi-dots-vertical" variant="text" verticalAlignment="middle" ontap={showOptions} />
            </CActionBar>
        {/if}
        <awebview
            bind:this={webView}
            debugMode={consoleEnabled}
            displayZoomControls={false}
            normalizeUrls={false}
            row={1}
            src={url}
            webConsoleEnabled={consoleEnabled}
            onshouldOverrideUrlLoading={shouldOverrideUrlLoading} />
        {#if $designStyle === 'modern'}
            <!-- floating controls over the map: current layer chip, then layers, colors and options buttons -->
            <label class="modernChip modernMapChip" horizontalAlignment="left" margin={10} row={1} verticalAlignment="top" ontap={selectLayer}>
                <cspan fontFamily={$fonts.mdi} fontSize={16 * $fontScale} fontWeight="normal" text="mdi-radar" />
                <cspan text={' ' + getLayerTitle(layer)} />
            </label>
            <stacklayout horizontalAlignment="right" margin={10} row={1} verticalAlignment="top">
                <mdbutton class="modernMapButton" text="mdi-layers" variant="text" ontap={selectLayer} />
                <mdbutton class="modernMapButton" text="mdi-palette" variant="text" ontap={seletMapColors} />
                <mdbutton class="modernMapButton" text="mdi-tune" variant="text" ontap={showOptions} />
            </stacklayout>
        {/if}
    </gridlayout>
</page>
