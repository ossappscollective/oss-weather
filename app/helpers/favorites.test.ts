import { beforeEach, describe, expect, it, vi } from 'vitest';

// favorites.ts imports the NativeScript runtime and the app helpers: only the favorites list is tested here
vi.mock('@nativescript/core', () => ({
    ApplicationSettings: { getString: (unusedKey: string, fallback: string) => fallback, setString: () => {} },
    ObservableArray: class extends Array {
        constructor(items: object[]) {
            super();
            this.push(...items);
        }
        static get [Symbol.species]() {
            return Array;
        }
        on() {}
        getItem(index: number) {
            return this[index];
        }
        setItem(index: number, item: object) {
            this[index] = item;
        }
    }
}));
vi.mock('@nativescript-community/l', () => ({}));
vi.mock('@shared/utils/svelte/ui', () => ({ globalObservable: { notify: () => {} } }));
vi.mock('polygon-lookup', () => ({ default: class {} }));
vi.mock('~/helpers/constants', () => ({ SETTINGS_FAVORITES: 'favorites' }));
vi.mock('~/services/api', () => ({}));
vi.mock('~/services/preferences', () => ({ prefs: { on: () => {} } }));
vi.mock('~/utils/time/utcOffset', () => ({ getTimezoneOffset: () => 0 }));
vi.mock('~/utils/ui/dialogs', () => ({}));
vi.mock('~/variables', () => ({}));

import { duplicateFavorite, favorites, getFavoriteKey, setFavoriteOMProviderModel, toggleFavorite } from './favorites';

describe('duplicateFavorite', () => {
    beforeEach(async () => {
        while (favorites.length) {
            await toggleFavorite(favorites.getItem(0));
        }
        await toggleFavorite({ name: 'Dublin', coord: { lat: 53.4, lon: -6.3 }, timezone: 'Europe/Dublin', provider: 'openmeteo', omModel: 'best_match' });
    });

    it('keeps the settings of the original and stays at the same place', async () => {
        await duplicateFavorite(favorites.getItem(0));
        const copy = favorites.getItem(1);
        expect(copy).toMatchObject({ name: 'Dublin', provider: 'openmeteo', omModel: 'best_match', isFavorite: true });
        expect(copy.coord.lat).toBeCloseTo(53.4, 6);
        expect(copy.coord.lon).toBe(-6.3);
    });

    it('gives each copy its own key when the same favorite is duplicated several times', async () => {
        const original = favorites.getItem(0);
        await duplicateFavorite(original);
        await Promise.all([duplicateFavorite(original), duplicateFavorite(original)]);
        await duplicateFavorite(favorites.getItem(1));
        expect(new Set(favorites.map((favorite) => getFavoriteKey(favorite))).size).toBe(5);
    });

    it('changes the model of the selected copy only', async () => {
        const original = favorites.getItem(0);
        await duplicateFavorite(original);
        await duplicateFavorite(original);
        await setFavoriteOMProviderModel({ ...favorites.getItem(2) }, 'gfs_seamless');
        expect(favorites.map((favorite) => favorite.omModel)).toEqual(['best_match', 'best_match', 'gfs_seamless']);
    });
});
