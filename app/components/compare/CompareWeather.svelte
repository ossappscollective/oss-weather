<script lang="ts">
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    import toColor from '@mapbox/to-color';
    import { NativeElementNode, NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CheckBox } from '@nativescript-community/ui-checkbox';
    import { CollectionViewWithSwipeMenu } from '@nativescript-community/ui-collectionview-swipemenu';
    import DrawerElement from '@nativescript-community/ui-drawer/svelte';
    import { PullToRefresh } from '@nativescript-community/ui-pulltorefresh';
    import { showSnack } from '@nativescript-community/ui-snackbar';
    import { ApplicationSettings, NavigatedData, Page, View } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import CActionBar from '~/components/common/CActionBar.svelte';
    import ListItemAutoSize from '~/components/common/ListItemAutoSize.svelte';
    import { FavoriteLocation } from '~/helpers/favorites';
    import { l, lc, slc } from '~/helpers/locale';
    import { NetworkConnectionStateEvent, NetworkConnectionStateEventData, networkService } from '~/services/api';
    import { getProviderForType, getWeather, getWeatherProviderKeys } from '~/services/providers/weatherproviderfactory';
    import { AVAILABLE_COMPARE_WEATHER_DATA, WeatherProps, getWeatherDataIcon, getWeatherDataTitle } from '~/services/weatherData';
    import { actionBarButtonHeight, windowInset } from '~/variables';
    import CompareLineChart from './CompareLineChart.svelte';
    import CompareWeatherIcons from './CompareWeatherIcons.svelte';

    const CHART_TYPE = {
        [WeatherProps.iconId]: 'weathericons',
        // [WeatherProps.windSpeed]: 'scatterchart',
        // [WeatherProps.windGust]: 'scatterchart',
        [WeatherProps.windBearing]: 'scatterchart'
    };

    const possibleDatas = AVAILABLE_COMPARE_WEATHER_DATA.map((prop) => ({
        id: prop,
        type: CHART_TYPE[prop] || 'linechart',
        title: getWeatherDataTitle(prop),
        ...getWeatherDataIcon(prop)
    }));

    const { weatherLocation }: { weatherLocation: FavoriteLocation } = $props();
    const providerColors = {};

    interface Model {
        id: string;
        title?: string;
        subtitle?: string;
        name: string;
        color: string;
        shortName: string;
    }

    const modelsList: Model[] = getWeatherProviderKeys().reduce((acc: Model[], val) => {
        const provider = getProviderForType(val);
        const models = provider.getModels();
        const keys = Object.keys(models);

        let colorGenerator = providerColors[val];
        if (!colorGenerator) {
            colorGenerator = providerColors[val] = new toColor(val, { saturation: 3, brightness: 0.8 });
        }
        if (keys.length) {
            // acc.push({
            //     type: 'sectionheader',
            //     id: provider.id,
            //     name: provider.getName(),
            //     // color: colorGenerator.getColor().hsl.formatted,
            //     shortName: provider.getName().replace(/[^A-Z]+/g, '')
            // });
            for (let index = 0; index < keys.length; index++) {
                const key = keys[index];
                acc.push({
                    id: provider.id + ':' + key,
                    title: provider.getName(),
                    subtitle: provider.getModelName(key),
                    name: provider.getName() + ': ' + key,
                    color: colorGenerator.getColor().hsl.formatted,
                    shortName: provider.getName().replace(/[^A-Z]+/g, '') + ': ' + key
                });
            }
        } else {
            acc.push({
                id: provider.id,
                name: provider.getName(),
                color: colorGenerator.getColor().hsl.formatted,
                shortName: provider.getName().replace(/[^A-Z]+/g, '')
            });
        }
        return acc;
    }, []);
    const models: string[] = JSON.parse(ApplicationSettings.getString('compare_models', '["meteofrance", "openweathermap", "openmeteo:best_match"]')).filter(
        (modelId: string) => modelsList.findIndex((model) => model.id === modelId) !== -1
    );
    const dataToCompare: any[] = JSON.parse(ApplicationSettings.getString('compare_data', '[{"id":"temperature","type":"linechart","forecast":"hourly"}]'));
    let page: NativeViewElementNode<Page>;
    let pullRefresh: NativeViewElementNode<PullToRefresh>;
    let networkConnected = $state(networkService.connected);
    let loading = $state(true);
    let data = $state.raw([]);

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
        networkService.on(NetworkConnectionStateEvent, onConnectionChanged);
        networkConnected = networkService.connected;
        return () => networkService.off(NetworkConnectionStateEvent, onConnectionChanged);
    });

    function onNavigatedTo(args: NavigatedData): void {
        if (models.length && dataToCompare) {
            refreshData();
        }
    }

    async function refreshData() {
        try {
            if (!weatherLocation) {
                showSnack({ message: l('no_location_set') });
                return;
            }
            if (!networkConnected) {
                showSnack({ message: l('no_network') });
                return;
            }
            loading = true;
            const now = Date.now();
            const errors = [];
            const weatherData = (
                await Promise.all(
                    models.map(async (modelId) => {
                        try {
                            const data = modelId.split(':');
                            const providerType = data[0];
                            // TODO: for Open-Meteo make a single request for all models
                            const weatherData = await getWeather(weatherLocation, { minutely: false, current: false, warnings: false, forceModel: true, model: data[1] }, providerType);
                            const model = modelsList.find((entry) => entry.id === modelId);
                            return { weatherData, model };
                        } catch (error) {
                            errors.push(error);
                            DEV_LOG && console.error(modelId, error, error.stack);
                            return null;
                        }
                    })
                )
            ).filter((result) => !!result);
            if (weatherData.length === 0) {
                showError(errors[0]);
            }
            const newItems = [];
            for (const compared of dataToCompare) {
                switch (compared.type) {
                    default:
                    case 'line':
                    case 'scatter':
                        newItems.push({
                            weatherData,
                            chartType: compared.type,
                            timestamp: now,
                            hidden: [],
                            ...compared
                        });
                }
            }
            data = newItems;
        } catch (err) {
            showError(err, { reportError: err.statusCode === undefined, showAsSnack: PRODUCTION });
        } finally {
            loading = false;
        }
    }
    async function onPullToRefresh() {
        try {
            if (pullRefresh) {
                pullRefresh.nativeView.refreshing = false;
            }
            loading = true;
            await refreshData();
        } catch (error) {
            showError(error);
        } finally {
            loading = false;
        }
    }

    let drawer: DrawerElement;
    let modelsCollectionView = $state.raw<NativeViewElementNode<CollectionViewWithSwipeMenu>>();
    let dataCollectionView = $state.raw<NativeViewElementNode<CollectionViewWithSwipeMenu>>();
    let collectionView = $state.raw<NativeViewElementNode<CollectionViewWithSwipeMenu>>();
    function toggleLeftDrawer() {
        drawer?.toggle('left');
    }
    function toggleRightDrawer() {
        drawer?.toggle('right');
    }

    let drawerOpened = false;
    function onDrawerStart() {
        drawerOpened = true;
    }

    function onDrawerClose() {
        drawerOpened = false;
        modelsCollectionView.nativeElement?.closeCurrentMenu();
    }

    let checkboxTapTimer;
    async function onModelTap(item, event) {
        try {
            if (item.type === 'checkbox' || item.type === 'switch') {
                // we dont want duplicate events so let s timeout and see if we clicking diretly on the checkbox
                const row = event.object instanceof View ? event.object.parent : null;
                const checkboxView: CheckBox = row instanceof View ? row.getViewById('checkbox') : null;
                checkboxTapTimer = setTimeout(() => {
                    checkboxView.checked = !checkboxView.checked;
                }, 10);
                return;
            }
        } catch (error) {
            showError(error);
        }
    }
    async function onModelCheckBox(item: Model, event) {
        // if (item.value === event.value) {
        //     return;
        // }
        const value = event.value;
        // item.value = value;
        if (checkboxTapTimer) {
            clearTimeout(checkboxTapTimer);
            checkboxTapTimer = null;
        }
        if (value) {
            models.push(item.id);
        } else {
            const index = models.indexOf(item.id);
            if (index >= 0) {
                models.splice(index, 1);
            }
        }
        ApplicationSettings.setString('compare_models', JSON.stringify(models));
    }
    async function onDataCheckBox(forecast: string, item, event) {
        const value = event.value;
        const index = dataToCompare.findIndex((compared) => compared.id === item.id && compared.forecast === forecast);
        if (index === -1) {
            if (value) {
                dataToCompare.push({ ...item, forecast });
            }
        } else {
            if (!value) {
                dataToCompare.splice(index, 1);
            }
        }
        DEV_LOG && console.log('onDataCheckBox', forecast, item.id, value, index, JSON.stringify(dataToCompare));
        ApplicationSettings.setString('compare_data', JSON.stringify(dataToCompare));
    }

    function isModelSelected(item) {
        return models.indexOf(item.id) !== -1;
    }
    function isHourlyDataSelected(item) {
        return dataToCompare.findIndex((compared) => compared.id === item.id && compared.forecast === 'hourly') !== -1;
    }
    function isDailyDataSelected(item) {
        return dataToCompare.findIndex((compared) => compared.id === item.id && compared.forecast === 'daily') !== -1;
    }

    function selectModelsTemplate(item, index, items) {
        if (item.type) {
            return item.type;
        }
        return 'default';
    }
    function selectDataTemplate(item, index, items) {
        DEV_LOG && console.log('selectDataTemplate', item.type);
        switch (item.type) {
            case 'weathericons':
            case 'scatterchart':
                return item.type;
            default:
                return 'linechart';
        }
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
        leftClosedDrawerAllowDraging={false}
        rightClosedDrawerAllowDraging={false}
        android:paddingBottom={$windowInset.bottom}
        onclose={onDrawerClose}
        onstart={onDrawerStart}>
        <gridlayout rows="auto,*" prop:mainContent>
            {#if !networkConnected}
                <label horizontalAlignment="center" row={1} text={l('no_network').toUpperCase()} verticalAlignment="middle" />
            {:else}
                <pullrefresh bind:this={pullRefresh} row={1} onrefresh={onPullToRefresh}>
                    <CollectionViewList bind:element={collectionView} id="data" itemTemplateSelector={selectDataTemplate} items={data}>
                        {#snippet template_linechart({ item })}
                            <CompareLineChart height={200} {item} {weatherLocation} />
                        {/snippet}
                        {#snippet template_scatterchart({ item })}
                            <CompareLineChart height={200} {item} {weatherLocation} />
                        {/snippet}
                        {#snippet template_weathericons({ item })}
                            <CompareWeatherIcons {item} {weatherLocation} />
                        {/snippet}
                    </CollectionViewList>
                </pullrefresh>
            {/if}
            <CActionBar showMenuIcon title={weatherLocation && weatherLocation.name}>
                <activityIndicator busy={loading} height={$actionBarButtonHeight} verticalAlignment="middle" visibility={loading ? 'visible' : 'collapse'} width={$actionBarButtonHeight} />
                <mdbutton class="actionBarButton" text="mdi-layers-triple" variant="text" verticalAlignment="middle" ontap={toggleLeftDrawer} />
                <mdbutton class="actionBarButton" text="mdi-sun-thermometer-outline" variant="text" verticalAlignment="middle" ontap={toggleRightDrawer} />
            </CActionBar>
        </gridlayout>
        <gridlayout prop:leftDrawer class="drawer" rows="auto,*,auto" width="300">
            <label class="actionBarTitle" margin="20 20 20 20" text={$slc('models')} />
            <CollectionViewList bind:element={modelsCollectionView} id="models" itemTemplateSelector={selectModelsTemplate} items={modelsList} row={1}>
                {#snippet template_sectionheader({ item })}
                    <label class="sectionHeader" text={item.name} />
                {/snippet}
                {#snippet children({ item })}
                    <ListItemAutoSize
                        borderLeftColor={item.color}
                        borderLeftWidth={6}
                        item={{ ...item, subtitleColor: item.color }}
                        padding="0 0 0 10"
                        titleProps={{
                            paddingTop: 10,
                            paddingBottom: 10
                        }}
                        ontap={(event) => onModelTap(item, event)}>
                        <checkbox
                            id="checkbox"
                            checked={isModelSelected(item)}
                            col={2}
                            ios:margin={10}
                            color={item.color}
                            fillColor={item.color}
                            verticalAlignment="center"
                            oncheckedChange={(event) => onModelCheckBox(item, event)} />
                    </ListItemAutoSize>
                {/snippet}
            </CollectionViewList>
            <mdbutton row={2} text={lc('refresh')} ontap={refreshData} />
        </gridlayout>
        <gridlayout prop:rightDrawer class="drawer" rows="auto,*,auto" width="300">
            <label class="actionBarTitle" margin="20 20 20 20" text={$slc('data')} />
            <CollectionViewList bind:element={dataCollectionView} id="data" items={possibleDatas} row={1}>
                {#snippet children({ item })}
                    <ListItemAutoSize
                        columns="*,auto,auto"
                        {item}
                        mainCol={0}
                        padding="0 0 0 10"
                        rows="50"
                        titleProps={{
                            paddingTop: 0,
                            paddingBottom: 0
                        }}>
                        <checkbox checked={isHourlyDataSelected(item)} col={1} ios:marginRight={10} verticalAlignment="center" oncheckedChange={(event) => onDataCheckBox('hourly', item, event)} />
                        <checkbox checked={isDailyDataSelected(item)} col={2} ios:marginRight={10} verticalAlignment="center" oncheckedChange={(event) => onDataCheckBox('daily', item, event)} />
                    </ListItemAutoSize>
                {/snippet}
            </CollectionViewList>
            <mdbutton row={2} text={lc('refresh')} ontap={refreshData} />
        </gridlayout>
    </drawer>
</page>
