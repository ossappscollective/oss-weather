<script lang="ts">
    // Auto-generated Svelte Native component for widget "ForecastWeatherWidget"
    import { Template } from '@nativescript-community/svelte-native/components';
    import { formatDate, l, lc } from '~/helpers/locale';
    import { titlecase } from '@nativescript-community/l';
    import { path } from '@nativescript/core';
    import { iconService, iconThemesFolder } from '~/services/icon';
    import { colors } from '~/variables';
    import WidgetChips from 'plugin-widgets/svelte/WidgetChips.svelte';
    import WidgetHourlyChart from 'plugin-widgets/svelte/WidgetHourlyChart.svelte';
    import type { WeatherWidgetData, WidgetConfig } from 'plugin-widgets/WidgetTypes';

    interface Props {
        config: WidgetConfig;
        data: WeatherWidgetData;
        size: { width: number; height: number };
        [key: string]: any;
    }
    const { config, data, size, ...rest }: Props = $props();

    const fontScaleFactor = $derived((config?.settings?.fontScale ?? 100) / 100);
    const { colorOnSurface, colorSurfaceVariant } = $derived($colors);
    const widgetColor = $derived(config.settings.color === null ? colorOnSurface : config.settings.color);
</script>

<gridlayout width={size.width} height={size.height} {...rest} class="widget-container">
    <stacklayout padding={14} orientation="vertical">
        <gridlayout columns="*,auto" rows="auto">
            <stacklayout orientation="vertical" col={0} verticalAlignment="top">
                <label text={data.locationName} fontSize={(12) * fontScaleFactor} maxLines={1} opacity={0.6} color={widgetColor}></label>
                <label text={data.temperature} fontSize={(Math.min((size.width * 0.15), Math.min((size.height * 0.15), 50))) * fontScaleFactor} maxLines={1} fontWeight="300" color={widgetColor}></label>
                <label text={data.description} fontSize={(14) * fontScaleFactor} maxLines={1} color={widgetColor}></label>
                <stacklayout orientation="horizontal">
                    <label text={data.temperatureLow} fontSize={(14) * fontScaleFactor} maxLines={1} opacity={0.6} color={widgetColor} verticalAlignment="center"></label>
                    <absolutelayout width={4} verticalAlignment="center"></absolutelayout>
                    <label text={data.temperatureHigh} fontSize={(14) * fontScaleFactor} maxLines={1} fontWeight="500" color={widgetColor} verticalAlignment="center"></label>
                </stacklayout>
            </stacklayout>
            <image src={(typeof data.iconPath === 'string' && data.iconPath.startsWith('/') ? data.iconPath : iconService.getIconPath(data.iconPath, true, false, config.iconSet))} width={(Math.min((size.width * 0.26), Math.min((size.height * 0.26), 80)) * 1.3)} height={(Math.min((size.width * 0.26), Math.min((size.height * 0.26), 80)) * 1.3)} visibility={(data.iconPath != null) ? 'visible' : 'collapsed'} col={1} verticalAlignment="top"></image>
        </gridlayout>
        <absolutelayout height={6}></absolutelayout>
        {#if config.settings.showChips !== false}
            <WidgetChips fontSize={(12) * fontScaleFactor} chips={data.chips} iconSize={14} maxWidth={(size.width - 28)} maxRows={2} limit={6} color={widgetColor}></WidgetChips>
        {:else}
            <stacklayout orientation="vertical"></stacklayout>
        {/if}
        <absolutelayout height={10}></absolutelayout>
        {#if size.height >= 380}
            <stacklayout orientation="vertical">
                <stacklayout orientation="vertical">
                        <gridlayout columns={(data.hourlyData?.slice(0, size.width >= 330 ? 6 : 5) ?? []).map(() => '*').join(',')} rows="auto">
                            {#each (data.hourlyData?.slice(0, size.width >= 330 ? 6 : 5) ?? []) as item, index (index)}
                            <stacklayout orientation="vertical" col={index}>
                                <label text={item.hour} fontSize={(11) * fontScaleFactor} maxLines={1} fontWeight="500" color={widgetColor} horizontalAlignment="center"></label>
                                <image src={(typeof item.iconPath === 'string' && item.iconPath.startsWith('/') ? item.iconPath : iconService.getIconPath(item.iconPath, true, false, config.iconSet))} width={20} height={20} horizontalAlignment="center"></image>
                            </stacklayout>
                            {/each}
                        </gridlayout>
                    <WidgetHourlyChart fontSize={(12) * fontScaleFactor} height={80} hours={data.hourlyData} limit={size.width >= 330 ? 6 : 5} color={widgetColor}></WidgetHourlyChart>
                </stacklayout>
                <absolutelayout height={8}></absolutelayout>
            </stacklayout>
        {:else}
            <stacklayout orientation="vertical"></stacklayout>
        {/if}
        <stacklayout orientation="vertical">
            {#each (data.dailyData?.slice(0, size.height >= 380 ? size.height >= 565 ? 6 : size.height >= 522 ? 5 : size.height >= 479 ? 4 : size.height >= 436 ? 3 : size.height >= 393 ? 2 : 1 : size.height >= 356 ? 4 : size.height >= 313 ? 3 : size.height >= 270 ? 2 : 1) ?? []) as item, index (index)}
            {#if size.width < 250}
                <gridlayout paddingTop={3} paddingBottom={3} columns="auto,6,auto,4,*,auto" rows="auto">
                    <image src={(typeof item.iconPath === 'string' && item.iconPath.startsWith('/') ? item.iconPath : iconService.getIconPath(item.iconPath, true, false, config.iconSet))} width={22} height={22} col={0} verticalAlignment="center"></image>
                    <absolutelayout width={6} col={1} verticalAlignment="center"></absolutelayout>
                    <label text={item.day} fontSize={(13) * fontScaleFactor} maxLines={1} fontWeight="500" color={widgetColor} col={2} verticalAlignment="center"></label>
                    <absolutelayout width={4} col={3} verticalAlignment="center"></absolutelayout>
                    <label text={item.date} fontSize={(11) * fontScaleFactor} maxLines={1} opacity={0.6} color={widgetColor} col={4} verticalAlignment="center"></label>
                    <stacklayout orientation="horizontal" col={5} verticalAlignment="center">
                        <label text={item.temperatureLow} fontSize={(13) * fontScaleFactor} maxLines={1} opacity={0.6} color={widgetColor} verticalAlignment="center"></label>
                        <absolutelayout width={4} verticalAlignment="center"></absolutelayout>
                        <label text={item.temperatureHigh} fontSize={(13) * fontScaleFactor} maxLines={1} fontWeight="500" color={widgetColor} verticalAlignment="center"></label>
                    </stacklayout>
                </gridlayout>
            {:else}
                <gridlayout paddingTop={4} paddingBottom={4} columns="auto,8,*,auto,5,auto,5,auto" rows="auto">
                    <image src={(typeof item.iconPath === 'string' && item.iconPath.startsWith('/') ? item.iconPath : iconService.getIconPath(item.iconPath, true, false, config.iconSet))} width={24} height={24} col={0} verticalAlignment="center"></image>
                    <absolutelayout width={8} col={1} verticalAlignment="center"></absolutelayout>
                    <stacklayout orientation="vertical" col={2} verticalAlignment="center">
                        <stacklayout orientation="horizontal">
                            <label text={item.day} fontSize={(14) * fontScaleFactor} maxLines={1} fontWeight="500" color={widgetColor} verticalAlignment="center"></label>
                            <absolutelayout width={4} verticalAlignment="center"></absolutelayout>
                            <label text={item.date} fontSize={(12) * fontScaleFactor} maxLines={1} opacity={0.6} color={widgetColor} verticalAlignment="center"></label>
                            <absolutelayout width={6} verticalAlignment="center"></absolutelayout>
                            {#if config.settings.showChips !== false}
                                <WidgetChips fontSize={(11) * fontScaleFactor} chips={item.chips} iconSize={12} chipSpacing={3} maxWidth={(size.width - 222)} limit={3} color={widgetColor} verticalAlignment="center"></WidgetChips>
                            {:else}
                                <stacklayout orientation="vertical" verticalAlignment="center"></stacklayout>
                            {/if}
                        </stacklayout>
                        <label text={item.description} fontSize={(12) * fontScaleFactor} maxLines={1} opacity={0.6} color={widgetColor}></label>
                    </stacklayout>
                    <label text={item.temperatureLow} fontSize={(13) * fontScaleFactor} maxLines={1} opacity={0.6} color={widgetColor} col={3} verticalAlignment="center"></label>
                    <absolutelayout width={5} col={4} verticalAlignment="center"></absolutelayout>
                    <gridlayout width={30} height={3} rows="auto" col={5} verticalAlignment="center">
                        <stacklayout width={30} height={3} backgroundColor={colorSurfaceVariant} borderRadius={2} orientation="horizontal"></stacklayout>
                        <stacklayout height={3} orientation="horizontal">
                            <absolutelayout width={(item.rangeStart * 30)}></absolutelayout>
                            <stacklayout width={((item.rangeEnd - item.rangeStart) * 30)} height={3} backgroundColor="#EF9F27" borderRadius={2} orientation="horizontal"></stacklayout>
                        </stacklayout>
                    </gridlayout>
                    <absolutelayout width={5} col={6} verticalAlignment="center"></absolutelayout>
                    <label text={item.temperatureHigh} fontSize={(14) * fontScaleFactor} maxLines={1} fontWeight="500" width={30} textAlignment="right" color={widgetColor} col={7} verticalAlignment="center"></label>
                </gridlayout>
            {/if}
            {/each}
        </stacklayout>
    </stacklayout>
</gridlayout>
