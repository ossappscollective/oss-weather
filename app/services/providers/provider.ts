import { lc } from '~/helpers/locale';

const singletons = {};

export abstract class Provider {
    id: string;
    private static _singleton: Provider;

    getName() {
        return lc(`provider.${this.id}`);
    }
    getModelName(key) {
        return key;
    }
    /** The model the app uses when none is asked for; undefined for a provider without models. Read by the broadcast API (QUERY_PROVIDERS). */
    getDefaultModel(): string | undefined {
        return undefined;
    }

    static getUrl() {
        return '';
    }
    /** Licence of the data, for the attribution a caller must show next to it (broadcast API). Empty: not stated. */
    static getLicense() {
        return '';
    }
    public static getSettings() {
        return [];
    }

    public static requiresApiKey() {
        return false;
    }
    public static hasApiKey(): boolean {
        return false;
    }
    public static getApiKey(): string {
        return null;
    }
    public static setApiKey(key: string) {}
    static getApiKeyDescription() {
        return null;
    }

    public static getInstance<T extends Provider>(this: new () => T): T {
        // we use static id because prototype.constructor.name might not be uniq when uglified
        const key = this['id'];
        if (!singletons[key]) {
            singletons[key] = new this();
        }
        return singletons[key];
    }
}
