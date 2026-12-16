import { request } from '~/services/api';
import type { RadarFrame } from './RadarWidget';

const CATALOG_MAX_AGE = 5 * 60 * 1000;

interface Catalog {
    baseUrl: string;
    host: string;
    past: RadarFrame[];
    nowcast: RadarFrame[];
    loadedAt: number;
}
// shared by all the radar widgets
let catalog: Catalog | undefined;

export async function loadCatalog(baseUrl: string) {
    if (catalog && catalog.baseUrl === baseUrl && Date.now() - catalog.loadedAt < CATALOG_MAX_AGE) {
        return catalog;
    }
    const { content } = await request<{ host?: string; radar: { past: RadarFrame[]; nowcast?: RadarFrame[] } }>({ url: `${baseUrl}/public/weather-maps.json`, method: 'GET' });
    catalog = { baseUrl, host: content.host || baseUrl, past: content.radar.past, nowcast: content.radar.nowcast ?? [], loadedAt: Date.now() };
    return catalog;
}

export function isCatalogStale() {
    return Date.now() - (catalog?.loadedAt ?? 0) > CATALOG_MAX_AGE;
}
