import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
import { closePopover } from '@nativescript-community/ui-popover/svelte5';
import { File, knownFolders, path } from '@nativescript/core';
import { openFile } from '@nativescript/core/utils';
import { showError } from '@shared/utils/showError';
import type { FeatureCollection, MultiPolygon } from 'geojson';
import PolygonLookup from 'polygon-lookup';
import { lc } from '~/helpers/locale';
import type { LocationAction } from '~/modules/registry';
import type { WeatherLocation } from '~/services/api';
import { hideLoading, showLoading, showToast } from '~/utils/ui';
import { MFProvider } from './mf';

const BRA_BOUNDS = [-4.855957, 41.310824, 9.645996, 51.124213];

let franceGeoJSON: FeatureCollection<MultiPolygon>;
let franceGeoJSONLookup: PolygonLookup;

function getFranceGeoJSON() {
    if (!franceGeoJSON) {
        franceGeoJSON = JSON.parse(File.fromPath(path.join(knownFolders.currentApp().path, 'assets/meteofrance/massifs.geojson')).readTextSync());
    }
    return franceGeoJSON;
}
function getFranceGeoJSONLookup() {
    if (!franceGeoJSONLookup) {
        franceGeoJSONLookup = new PolygonLookup(getFranceGeoJSON());
    }
    return franceGeoJSONLookup;
}

function findMassifId(location: Pick<WeatherLocation, 'coord'>) {
    return getFranceGeoJSONLookup().search(location.coord.lon, location.coord.lat)?.properties.code ?? -1;
}

/** mountain avalanche bulletins (BRA) only cover the French massifs */
function isBRALocation(location: Pick<WeatherLocation, 'coord' | 'timezone'>) {
    const { lat, lon } = location.coord;
    return location.timezone === 'Europe/Paris' && lon >= BRA_BOUNDS[0] && lon <= BRA_BOUNDS[2] && lat >= BRA_BOUNDS[1] && lat <= BRA_BOUNDS[3] && findMassifId(location) !== -1;
}

async function openBRA(massifId: string | number) {
    try {
        showLoading();
        const pdfFile = await MFProvider.getBRA(massifId);
        DEV_LOG && console.log('massifId', massifId, pdfFile.path);
        openFile(pdfFile.path);
    } finally {
        hideLoading();
    }
}

async function selectAndOpenBRA() {
    const geoJSON = getFranceGeoJSON();
    const options = geoJSON.features
        .map((feature) => ({
            name: feature.properties.title,
            subtitle: `${feature.properties.Departemen} (${feature.properties.mountain})`,
            id: feature.properties.code
        }))
        .sort((first, second) => first.name.localeCompare(second.name));
    const OptionSelect = (await import('~/components/common/OptionSelect.svelte')).default;
    // iOS drops a sheet shown while the popover is still dismissing
    await closePopover();
    const result = await showBottomSheet({
        parent: null,
        view: OptionSelect,
        peekHeight: 400,
        ignoreTopSafeArea: true,
        props: {
            title: lc('bra'),
            options,
            rowHeight: 58,
            height: 400
        }
    });
    if (result) {
        await openBRA(result.id);
    }
}

export const braAction: LocationAction = {
    id: 'bra',
    icon: 'mdi-snowflake-alert',
    nameKey: 'bra',
    isAvailable: isBRALocation,
    async run(location) {
        try {
            const massifId = findMassifId(location);
            if (massifId !== -1) {
                await openBRA(massifId);
            } else {
                showToast(lc('failed_to_find_bra'));
            }
        } catch (error) {
            showError(error);
        }
    },
    runLongPress: selectAndOpenBRA
};
