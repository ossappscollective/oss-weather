<script lang="ts">
    import { Align, FontMetrics, Paint } from '@nativescript-community/ui-canvas';
    import { Application, ApplicationSettings, Color, ObservableArray, OrientationChangedEventData } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { l, lc } from '~/helpers/locale';
    import type { WeatherData } from '~/services/providers/weather';
    import { accentFontWeight, colors, designStyle, fontScale, fonts, screenWidthDips, windowInset } from '~/variables';
    import { styledDataIcon } from '~/utils/design/designStyle';
    import { modernColors } from '~/helpers/modernTheme';

    // modern zoom presets (hours visible at once); null keeps the default zoom, a huge one shows all
    const ZOOM_PRESETS: { hours: number; label: string }[] = [
        { hours: 24, label: '24 h' },
        { hours: 48, label: '48 h' },
        { hours: 72, label: '72 h' },
        { hours: 100000, label: 'all' }
    ];

    import { NavigatedData, Page } from '@nativescript/core';
    import { untrack } from 'svelte';
    import CActionBar from '~/components/common/CActionBar.svelte';
    import { CHARTS_LANDSCAPE, CHARTS_PORTRAIT_FULLSCREEN } from '~/helpers/constants';
    import { FavoriteLocation } from '~/helpers/favorites';
    import { NetworkConnectionStateEvent, NetworkConnectionStateEventData, networkService } from '~/services/api';
    import { WeatherProps, getWeatherDataIcon, weatherDataService } from '~/services/weatherData';
    import { actionBarButtonHeight } from '~/variables';
    import HourlyChartView from './HourlyChartView.svelte';
    import { isLandscape } from '~/utils/ui';

    const labelPaint = new Paint();
    labelPaint.textSize = 13;
    labelPaint.setTextAlign(Align.CENTER);

    const mFontMetricsBuffer = new FontMetrics();

    const { colorOnSurface, colorOutline } = $derived($colors);
    const modern = $derived($designStyle === 'modern');
    let zoomHours = $state(48);
    const currentData = weatherDataService.currentWeatherData;
    interface Props {
        weatherLocation: FavoriteLocation;
        weatherData: WeatherData;
        forecast?: string;
        dataToShow?: WeatherProps[];
        [key: string]: any;
    }
    const {
        weatherLocation,
        weatherData,
        forecast = 'hourly',
        dataToShow = [
            ...new Set(
                [WeatherProps.windSpeed, WeatherProps.precipAccumulation, WeatherProps.cloudCover]
                    .filter((prop) => currentData.includes(prop))
                    .concat([WeatherProps.windSpeed, WeatherProps.windBearing, WeatherProps.iconId, WeatherProps.temperature])
            )
        ],
        ...rest
    }: Props = $props();

    let page: NativeViewElementNode<Page>;
    // let pullRefresh: NativeViewElementNode<PullToRefresh>;
    let networkConnected = $state(networkService.connected);
    const loading = false;
    const screenOrientation = ApplicationSettings.getBoolean('charts_landscape', CHARTS_LANDSCAPE) ? 'landscape' : undefined;
    let chartHeight = $state(!screenOrientation && !ApplicationSettings.getBoolean('charts_portrait_fullscreen', CHARTS_PORTRAIT_FULLSCREEN) ? screenWidthDips : undefined);
    let chartView = $state.raw<ReturnType<typeof HourlyChartView>>();

    const hidden: string[] = [];
    const legends = new ObservableArray<any>([]);
    // modern legend chips: a plain array copy for {#each}, with the data icons
    let legendItems = $state.raw([]);
    const updateLegendItems = () => (legendItems = Array.from({ length: legends.length }, (unused, index) => legends.getItem(index)));
    $effect(() => {
        legends.on(ObservableArray.changeEvent, updateLegendItems);
        updateLegendItems();
        return () => legends.off(ObservableArray.changeEvent, updateLegendItems);
    });
    function legendIcon(key: string) {
        return styledDataIcon($designStyle, getWeatherDataIcon(key)) ?? { fontFamily: 'mdi', icon: '' };
    }

    function onOrientationChanged(event: OrientationChangedEventData) {
        const landscape = isLandscape(event.newValue);
        chartHeight = !landscape && !ApplicationSettings.getBoolean('charts_portrait_fullscreen', CHARTS_PORTRAIT_FULLSCREEN) ? screenWidthDips : undefined;
    }

    function onConnectionChanged(event: NetworkConnectionStateEventData) {
        try {
            if (networkConnected !== event.data.connected) {
                networkConnected = event.data.connected;
            }
        } catch (error) {
            showError(error);
        }
    }
    $effect(() => {
        Application.on(Application.orientationChangedEvent, onOrientationChanged);
        networkService.on(NetworkConnectionStateEvent, onConnectionChanged);
        networkConnected = networkService.connected;
        return () => {
            Application.off(Application.orientationChangedEvent, onOrientationChanged);
            networkService.off(NetworkConnectionStateEvent, onConnectionChanged);
        };
    });

    function onNavigatedTo(args: NavigatedData): void {
        // updateLineChart();
        updatePaint();
    }

    function updatePaint() {
        labelPaint.textSize = 10 * $fontScale;
        labelPaint.getFontMetrics(mFontMetricsBuffer);
        chartView?.getChart()?.invalidate();
    }
    $effect(() => {
        void $fontScale;
        untrack(updatePaint);
    });

    function toggleLegend(legendItem, event) {
        try {
            legendItem.enabled = !legendItem.enabled;
            const index = legends.findIndex((legend) => legend.id === legendItem.id);
            const hiddenIndex = hidden.indexOf(legendItem.id);
            if (hiddenIndex >= 0 && legendItem.enabled) {
                hidden.splice(hiddenIndex, 1);
            } else if (hiddenIndex === -1 && !legendItem.enabled) {
                hidden.push(legendItem.id);
            }
            if (index >= 0) {
                const chart = chartView?.getChart();
                if (chart) {
                    const enabled = legendItem.enabled;
                    const set = chart.data.getDataSetByLabel(legendItem.id, false);
                    set.visible = enabled;
                    // switch (legendItem.chartType) {
                    //     case 'scatterchart':
                    //         (set as ScatterDataSet).scatterShapeSize=(enabled ? 4 : 0);
                    //         break;
                    //     default:
                    //         (set as LineDataSet).drawCircles=(enabled);
                    //         (set as LineDataSet).lineWidth = (enabled ? LINE_WIDTH : 0);
                    //         break;
                    // }
                    chart.invalidate();
                }
                legends.setItem(index, legendItem);
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<page bind:this={page} id="comparesingle" actionBarHidden={true} {screenOrientation} onnavigatedTo={onNavigatedTo}>
    <gridlayout class="pageContent" rows="auto,*" android:paddingBottom={$windowInset.bottom}>
        {#if !networkConnected && !weatherData}
            <label horizontalAlignment="center" row={1} text={l('no_network').toUpperCase()} verticalAlignment="middle" />
        {:else}
            <!-- modern: zoom switch, the chart filling the page. Then the legend chips (wrapped) under the chart -->
            <gridlayout row={1} rows="auto,*,auto" {...rest}>
                {#if modern}
                    <gridlayout class="modernSegmented modernSegmentedOnPage" columns="auto,auto,auto,auto" horizontalAlignment="left" margin="4 14 8 14">
                        {#each ZOOM_PRESETS as preset, index (preset.hours)}
                            <label
                                class={zoomHours === preset.hours ? 'modernSegment modernSegmentCompact modernSegmentSelected' : 'modernSegment modernSegmentCompact'}
                                col={index}
                                text={preset.hours > 1000 ? lc(preset.label) : preset.label}
                                ontap={() => (zoomHours = preset.hours)} />
                        {/each}
                    </gridlayout>
                {/if}
                <HourlyChartView
                    bind:this={chartView}
                    {dataToShow}
                    height={modern ? 'auto' : chartHeight}
                    hourly={weatherData.hourly}
                    row={1}
                    verticalAlignment={chartHeight && !modern ? 'center' : 'stretch'}
                    visibleHours={modern ? zoomHours : null}
                    {legends} />
                <wraplayout padding="4 11 8 11" row={2}>
                    {#each legendItems as legend (legend.id)}
                        <label
                            class={modern ? 'modernChip' : null}
                            backgroundColor={legend.enabled ? new Color(legend.color || colorOnSurface).setAlpha(40).hex : $modernColors.colorModernCard}
                            borderRadius={15}
                            margin={3}
                            opacity={legend.enabled ? 1 : 0.5}
                            padding="5 12 5 12"
                            ontap={(event) => toggleLegend(legend, event)}>
                            <cspan color={legend.color} fontFamily={$fonts[legendIcon(legend.id).fontFamily]} fontSize={16 * $fontScale} text={legendIcon(legend.id).icon} />
                            <cspan text={' ' + legend.name} />
                        </label>
                    {/each}
                </wraplayout>
            </gridlayout>
        {/if}
        <CActionBar showMenuIcon titleProps={{ visibility: 'visible' }}>
            {#snippet subtitle()}<span fontWeight={$accentFontWeight} text={weatherLocation && weatherLocation.name} />{/snippet}
            {#snippet subtitle2()}<span color={colorOutline}
                fontSize={12}
                fontWeight="normal"
                text={'\n' + lc(forecast) + (modern && weatherData?.hourly?.length ? ' · ' + lc('days_count', Math.round(weatherData.hourly.length / 24)) : '')} />{/snippet}
            <activityIndicator busy={loading} height={$actionBarButtonHeight} verticalAlignment="middle" visibility={loading ? 'visible' : 'collapse'} width={$actionBarButtonHeight} />
            {#if modern}
                <mdbutton class="actionBarButton" text="mdi-restore" variant="text" ontap={() => chartView?.resetVisibleHours()} />
            {/if}
        </CActionBar>
    </gridlayout>
</page>
