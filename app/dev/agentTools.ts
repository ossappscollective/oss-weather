import { Frame } from '@nativescript/core';
import { closeBottomSheet, isBottomSheetOpened } from '@nativescript-community/ui-bottomsheet/svelte5';
import { closePopover, isPopoverOpened } from '@nativescript-community/ui-popover/svelte5';
import type { ToolEntry } from '@shared/dev/agentBridge/registry';
import { currentColorTheme, currentTheme, selectTheme } from '@shared/helpers/theme';
// not the throttled navigate of the shared helpers: a tool can be called twice in a row
import { goBack, navigate } from '@nativescript-community/svelte-native';
import { get } from 'svelte/store';
import { lc } from '~/helpers/locale';
import { selectValue, showAlertOptionSelect } from '~/utils/ui';
import { colors, designStyle, imperialUnits } from '~/variables';

interface OptionSpec {
    title: string;
    data: unknown;
}

interface OptionSelectSpec {
    title?: string;
    options: OptionSpec[];
    current?: unknown;
    menu?: boolean;
    props?: Record<string, unknown>;
}

const MENU_ROW_HEIGHT = 56;

// the dialog stays open while the agent presses a row: its result is read afterwards
let pending: Promise<{ picked?: unknown; dismissed?: boolean }> | null = null;

// what a long press on a row of the dialog reported: the handler of the row is the app's own
const longPresses: unknown[] = [];

// `settings` or `settings/<id>` for a page of the settings (appearance, units, icons, charts, providers, weather_data...)
const SETTINGS_ROUTE = /^settings(?:\/([a-z_]+))?$/;

const ROUTES: Record<string, () => Promise<unknown>> = {
    fontScale: async () => navigate({ page: (await import('~/components/settings/FontSizeSettingScreen.svelte')).default })
};

export async function navigateTo(route: string) {
    const settings = SETTINGS_ROUTE.exec(route);
    if (settings) {
        const page = (await import('~/components/settings/Settings.svelte')).default;
        await navigate({ page, props: settings[1] ? { title: settings[1], subSettingsOptions: settings[1] } : {} });
        return;
    }
    const open = ROUTES[route];
    if (!open) {
        throw new Error(`unknown route "${route}", known: settings, settings/<id>, ${Object.keys(ROUTES).join(', ')}`);
    }
    await open();
}

// bridge.restore closes the popovers and the bottom sheets of the app the way the app does
export async function dismissOverlay() {
    if (isPopoverOpened()) {
        await closePopover();
        return true;
    }
    if (isBottomSheetOpened()) {
        await closeBottomSheet();
        return true;
    }
    return false;
}

export const agentTools: Record<string, ToolEntry> = {
    'app.back': {
        description: 'Goes back one page, like the back button of the bar.',
        handler: () => {
            goBack();
            return { back: true };
        }
    },
    'ui.selectTheme': {
        description: 'Opens the theme select of the app (the dialog of its settings). Returns at once: press a row, then read app.state.',
        handler: () => {
            selectTheme();
            return { opened: true };
        }
    },
    'app.state': {
        description: 'What the running app derived from its settings: the real theme, the color theme, the design style, the unit system and two colors. Compare it with settings.get after a settings.set.',
        handler: () => ({
            frameBusy: !!Reflect.get(Frame.topmost() ?? {}, '_executingContext'),
            defaultTheme: DEFAULT_THEME,
            realTheme: get(currentTheme),
            colorTheme: get(currentColorTheme),
            designStyle: get(designStyle),
            imperialUnits,
            colorBackground: get(colors).colorBackground,
            colorPrimary: get(colors).colorPrimary
        })
    },
    'i18n.lc': {
        description: 'A string of the app in its current language: (key, ...args). A flow can press the text of a row without knowing the language.',
        handler: (key: string, ...args: unknown[]) => lc(key, ...args)
    },
    'ui.showOptionSelect': {
        description: 'Opens the OptionSelect alert: ({ title?, options: [{ title, data }], current?, menu?, props? }), as a choice (circle rows) or with menu: true as a menu of plain rows. Returns at once, read the pick with ui.optionSelectResult.',
        handler: ({ title, options, current, menu, props }: OptionSelectSpec) => {
            longPresses.length = 0;
            const onLongPress = (item: OptionSpec) => longPresses.push(item.data);
            const result = menu
                ? showAlertOptionSelect({ isMenu: true, autoSizeListItem: true, height: options.length * MENU_ROW_HEIGHT, options: options.map((option) => ({ ...option, name: option.title })), onLongPress, ...props }, title ? { title } : undefined).then((item) => item?.data)
                : selectValue(options, current, title ? { title } : undefined, { onLongPress, ...props });
            pending = result.then((picked) => (picked === undefined ? { dismissed: true } : { picked }));
            return { opened: options.length };
        }
    },
    'ui.optionSelectLongPresses': {
        description: 'The data of the rows long pressed in the dialog of ui.showOptionSelect since it opened.',
        handler: () => [...longPresses]
    },
    'ui.optionSelectResult': {
        description: 'The data of the row picked in the dialog of ui.showOptionSelect, or { dismissed: true }; waits for it up to timeoutMs (default 5000).',
        handler: async (timeoutMs = 5000) => {
            if (!pending) {
                throw new Error('no dialog was opened with ui.showOptionSelect');
            }
            const timeout = new Promise<{ timeout: true }>((resolve) => setTimeout(() => resolve({ timeout: true }), timeoutMs));
            return Promise.race([pending, timeout]);
        }
    }
};
