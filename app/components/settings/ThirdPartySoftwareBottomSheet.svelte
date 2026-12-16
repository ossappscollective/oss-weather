<script lang="ts">
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    import { openLink } from '~/utils/ui';
    import ListItemAutoSize from '~/components/common/ListItemAutoSize.svelte';
    // technique for only specific properties to get updated on store change

    const licences = require('~/licenses.json');

    const items = [
        {
            moduleName: 'Tabler Icons',
            moduleUrl: 'https://tabler.io/icons'
        },
        {
            moduleName: 'Inter',
            moduleUrl: 'https://rsms.me/inter/'
        },
        {
            moduleName: 'Weather Icons',
            moduleUrl: 'https://erikflowers.github.io/weather-icons/'
        },
        {
            moduleName: 'LibreWXR',
            moduleUrl: 'https://librewxr.net'
        },
        {
            moduleName: 'OpenStreetMap',
            moduleUrl: 'https://www.openstreetmap.org/copyright'
        },
        {
            moduleName: 'NativeScript',
            moduleUrl: 'https://github.com/NativeScript/NativeScript'
        }
    ].concat(licences.dependencies);

    function onTap(item) {
        if (item.moduleUrl) {
            openLink(item.moduleUrl);
        }
    }
</script>

<gesturerootview rows="auto">
    <CollectionViewList id="trackingScrollView" height="300" ios:contentInsetAdjustmentBehavior={2} itemIdGenerator={(item, index) => index} {items}>
        {#snippet children({ item })}
            <ListItemAutoSize item={{ title: item.moduleName, subtitle: item.moduleUrl }} ontap={() => onTap(item)} />
        {/snippet}
    </CollectionViewList>
</gesturerootview>
