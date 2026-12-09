export type WidgetSettings = Record<string, any>;

// global < kind < instance, per key
export function resolveWidgetSettings(globalSettings?: WidgetSettings, kindSettings?: WidgetSettings, instanceSettings?: WidgetSettings): WidgetSettings {
    return { ...globalSettings, ...kindSettings, ...instanceSettings };
}
