<script lang="ts">
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    import { ObservableArray, TextField } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { closeModal } from '@nativescript-community/svelte-native';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import CActionBar from '~/components/common/CActionBar.svelte';
    import type { FavoriteLocation } from '~/helpers/favorites';
    import { favoriteIcon, favoriteIconColor, isFavorite, toggleFavorite } from '~/helpers/favorites';
    import { getLocationName } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { photonSearch } from '~/services/api';
    import { actionBarButtonHeight, colors, designStyle, fontScale, windowInset } from '~/variables';
    import { groupPosition } from '~/utils/settings/settingsGroups';
    import { groupRowClass } from '~/utils/settings/groupClass';
    import IconButton from './common/IconButton.svelte';
    import ListItemAutoSize from './common/ListItemAutoSize.svelte';

    interface Props {
        startQuery?: string;
        // the page searches cities by default, those props let it search any other kind of place
        title?: string;
        hint?: string;
        search?: (query: string) => Promise<any[]>;
        getInfo?: (item) => { title: string; lines: string[] };
        icon?: string;
        showFavorite?: boolean;
        // adds a button removing the current choice: the page then returns null
        clearable?: boolean;
    }
    const {
        startQuery = null,
        title = lc('search_city'),
        hint = lc('search'),
        search = photonSearch,
        getInfo = (item: FavoriteLocation) => ({
            title: getLocationName(item),
            lines: [item.sys.state, item.sys.country].filter((text) => !!text)
        }),
        icon = 'mdi-map-marker-circle',
        showFavorite = true,
        clearable = false
    }: Props = $props();

    let textField: NativeViewElementNode<TextField>;
    let loading = $state(false);
    // modern: a "no results" message once a search found nothing
    let searchedText = $state<string>(null);
    let searchResults = $state.raw<ObservableArray<FavoriteLocation>>(new ObservableArray());
    // modern: a rounded search field and the results in one card
    const modern = $derived($designStyle === 'modern');
    function resultGroupPosition(item: FavoriteLocation) {
        return modern ? groupPosition(searchResults.indexOf(item), searchResults.length, () => undefined) : null;
    }
    let searchAsTypeTimer: NodeJS.Timeout;
    let currentSearchText = $state<string>();

    function focus() {
        textField && textField.nativeView.requestFocus();
    }
    function unfocus() {
        clearSearchTimeout();
    }

    function onTextChange(event: { value: string }) {
        const query = event.value;
        clearSearchTimeout();

        if (query && query.length > 2) {
            searchAsTypeTimer = setTimeout(() => {
                searchAsTypeTimer = null;
                searchCity();
            }, 500);
        } else if (currentSearchText && currentSearchText.length > 2) {
            unfocus();
        }
        currentSearchText = query;
    }

    async function searchCity() {
        const query = currentSearchText;
        try {
            clearSearchTimeout();
            if (!query) {
                return;
            }
            loading = true;
            searchedText = query;
            const results = await search(query);
            // a newer query was typed meanwhile
            if (query !== currentSearchText) {
                return;
            }
            searchResults = new ObservableArray(showFavorite ? results.map((result) => ({ ...result, isFavorite: isFavorite(result) })) : results);
        } catch (err) {
            showError(err);
        } finally {
            // the loading state belongs to the latest query
            if (query === currentSearchText) {
                loading = false;
            }
        }
    }

    function clearSearchTimeout() {
        if (searchAsTypeTimer) {
            clearTimeout(searchAsTypeTimer);
            searchAsTypeTimer = null;
        }
    }

    function close(item: FavoriteLocation) {
        clearSearchTimeout();
        closeModal(item);
    }
    let firstLayout = true;
    function onLayoutChange() {
        if (firstLayout) {
            firstLayout = false;
            // we need to wait a bit before requesting focus or the keyboard wont show on android
            setTimeout(() => {
                if (startQuery) {
                    currentSearchText = startQuery;
                    searchCity();
                } else {
                    focus();
                }
            }, 100);
        }
    }
    async function toggleItemFavorite(item: FavoriteLocation) {
        try {
            item = await toggleFavorite(item);
            const index = searchResults.findIndex((result) => result.coord.lat === item.coord.lat && result.coord.lon === item.coord.lon);
            if (index > -1) {
                searchResults.setItem(index, item);
            }
        } catch (error) {
            showError(error);
        }
    }

    function clearSearch() {
        clearSearchTimeout();
        currentSearchText = null;
        textField.nativeView.text = null;
        searchResults = new ObservableArray();
        searchedText = null;
        focus();
    }
    function getRegion(item) {
        return getInfo(item).lines.join(', ');
    }
    function getItem(item) {
        const info = getInfo(item);
        return {
            title: info.title,
            subtitle: info.lines.join('\n')
        };
    }
</script>

<!-- <frame backgroundColor="transparent"> -->
<page actionBarHidden={true}>
    <gridlayout class="pageContent" rows="auto,auto,*" onlayoutChanged={onLayoutChange}>
        <CActionBar modalWindow {title}>
            {#if !modern}
                <activityIndicator busy={loading} height={$actionBarButtonHeight} verticalAlignment="middle" visibility={loading ? 'visible' : 'collapse'} width={$actionBarButtonHeight} />
            {/if}
            {#if clearable}
                <mdbutton class="actionBarButton" text="mdi-trash-can" variant="text" ontap={() => close(null)} />
            {/if}
        </CActionBar>
        {#if modern}
            <!-- rounded field: search icon, text, clear button -->
            <gridlayout class="modernSearchField" columns="auto,*,auto" margin="6 14 10 14" row={1}>
                <label class="modernMenuIcon modernSecondary" marginLeft={14} text="mdi-magnify" verticalAlignment="center" />
                <textfield
                    bind:this={textField}
                    class="modernSearchInput"
                    col={1}
                    floating="false"
                    {hint}
                    returnKeyType="search"
                    text={startQuery}
                    variant="none"
                    ontextChange={onTextChange}
                    onreturnPress={searchCity} />
                <IconButton col={2} gray={true} isHidden={!currentSearchText} size={40} text="mdi-close" ontap={clearSearch} />
            </gridlayout>
        {:else}
            <textfield bind:this={textField} floating="false" {hint} returnKeyType="search" row={1} text={startQuery} ontextChange={onTextChange} onreturnPress={searchCity} />
        {/if}
        {#if modern}
            <!-- same indeterminate bar as the main page, then the empty result message -->
            {#if loading}
                <progress backgroundColor="transparent" busy={true} height={4} indeterminate={true} row={2} verticalAlignment="top" />
            {/if}
            {#if !loading && searchedText && !searchResults?.length}
                <stacklayout horizontalAlignment="center" paddingLeft={28} paddingRight={28} row={2} verticalAlignment="middle">
                    <label class="modernEmptyIcon" color={$colors.colorOnSurfaceVariant} horizontalAlignment="center" text="mdi-magnify" verticalTextAlignment="center" />
                    <label class="modernEmptyTitle" text={lc('no_results')} />
                    <label class="modernEmptyText" text={lc('no_results_desc', searchedText)} textWrap={true} />
                </stacklayout>
            {/if}
        {/if}
        <CollectionViewList items={searchResults} paddingBottom={$windowInset.bottom} row={2}>
            {#snippet children({ item })}
                {#if modern}
                    <gridlayout class={groupRowClass(resultGroupPosition(item))} columns="auto,*,auto" padding="10 4 10 14" rippleColor={$colors.colorOnSurface} ontap={() => close(item)}>
                        <label class="modernMenuIcon modernSecondary" text={icon} verticalAlignment="center" />
                        <stacklayout col={1} verticalAlignment="center">
                            <label class="modernTitle modernStrong" lineBreak="end" maxLines={2} text={getInfo(item).title} textWrap={true} />
                            <label class="modernSubtitle modernEllipsis" text={getRegion(item)} />
                        </stacklayout>
                        {#if showFavorite}
                            <mdbutton
                                class="actionBarButton"
                                col={2}
                                color={favoriteIconColor(item)}
                                rippleColor="#EFB644"
                                text={favoriteIcon(item)}
                                variant="text"
                                ontap={() => toggleItemFavorite(item)} />
                        {/if}
                    </gridlayout>
                {:else}
                    <ListItemAutoSize disableCss={false} item={getItem(item)} ontap={() => close(item)}>
                        {#if showFavorite}
                            <mdbutton
                                class="icon-btn"
                                col={2}
                                color={favoriteIconColor(item)}
                                rippleColor="#EFB644"
                                text={favoriteIcon(item)}
                                variant="text"
                                verticalAlignment="top"
                                ontap={() => toggleItemFavorite(item)} />
                        {/if}
                    </ListItemAutoSize>
                {/if}
                <!-- <gridlayout col={1} columns="*,auto" padding="10" paddingLeft={10} rippleColor="#aaa" rows="auto,*" verticalAlignment="middle" on:tap={() => close(item)}>
                    <label fontSize={18} lineBreak="end" maxLines={1} text={item.name} />
                    <label color={colorOnSurfaceVariant} fontSize={14} row={1}>
                        <cspan text={item.sys.state || item.sys.country} />
                        <cspan text={' (' + item.sys.postcode + ')'} visibility={item.sys.postcode ? 'visible' : 'hidden'} />
                        <cspan text={'\n' + item.sys.country} visibility={item.sys.state ? 'visible' : 'hidden'} />
                    </label>
                </gridlayout> -->
            {/snippet}
        </CollectionViewList>
    </gridlayout>
</page>
<!-- </frame> -->
