import { getProviderClass, getProviderKeys, type ProviderKind } from '~/modules/registry';
import { getAqiProviderType, getMarineProviderType, getProviderType } from '~/services/providers/weatherproviderfactory';
import { QUERY_API_VERSION } from './queryRequest';

// The answer of QUERY_PROVIDERS: what a caller (Tarn, ...) may ask for in QUERY_WEATHER. Built from the module registry, so a removed module is simply not listed.
// Size: a few KB (the callers refuse more than 64 KB). Names are the display names of the app, in the language of the app.

const KINDS: readonly ProviderKind[] = ['weather', 'aqi', 'marine'];
const MAX_PROVIDERS = 24;
const MAX_MODELS = 64;

export function buildProviderCatalog(appVersionCode: number) {
    const ids = [...new Set(KINDS.flatMap((kind) => getProviderKeys(kind)))].slice(0, MAX_PROVIDERS);
    const providers = ids.map((id) => {
        const kinds = KINDS.filter((kind) => getProviderClass(kind, id));
        const weather = getProviderClass('weather', id);
        const first = getProviderClass(kinds[0], id);
        const entry: Record<string, unknown> = {
            id,
            name: first.getInstance().getName(),
            kinds,
            requiresApiKey: first.requiresApiKey(),
            // a provider that needs no key is "has a key" for the caller: it can be asked
            hasApiKey: !first.requiresApiKey() || first.hasApiKey(),
            capabilities: { aqi: kinds.includes('aqi'), marine: kinds.includes('marine') }
        };
        if (weather) {
            const instance = weather.getInstance();
            const models = Object.entries(instance.getModels() ?? {})
                .slice(0, MAX_MODELS)
                .map(([modelId, name]) => ({ id: modelId, name: String(name) }));
            entry.models = models;
            const defaultModel = instance.getDefaultModel();
            if (defaultModel && models.some((model) => model.id === defaultModel)) {
                entry.defaultModel = defaultModel;
            }
        }
        return entry;
    });
    const weatherProvider = getProviderClass('weather', getProviderType())?.getInstance();
    return {
        apiVersion: QUERY_API_VERSION,
        appVersionCode,
        defaults: {
            weather: getProviderType(),
            aqi: getAqiProviderType(),
            marine: getMarineProviderType(),
            model: weatherProvider?.getDefaultModel()
        },
        providers
    };
}
