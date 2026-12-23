import { alert } from '@nativescript-community/ui-dialogs';
import type { View } from '@nativescript/core';
import type { ToolEntry } from '@shared/dev/agentBridge/registry';
import { navigate } from '@shared/utils/svelte/ui';
import { resolveComponentElement } from '@shared/utils/ui';

interface OptionSpec {
    title: string;
    data: unknown;
}

interface OptionSelectSpec {
    title?: string;
    options: OptionSpec[];
    current?: unknown;
    props?: Record<string, unknown>;
}

const ROW_HEIGHT = 56;
const openDialogs = new Set<View>();

// the dialog stays open while the agent presses a row: its result is read afterwards
let pending: Promise<{ picked?: unknown; dismissed?: boolean }> | null = null;

const ROUTES: Record<string, () => Promise<unknown>> = {
    settings: async () => navigate({ page: (await import('~/components/settings/Settings.svelte')).default })
};

export async function navigateTo(route: string) {
    const open = ROUTES[route];
    if (!open) {
        throw new Error(`unknown route "${route}", known: ${Object.keys(ROUTES).join(', ')}`);
    }
    await open();
}

// the content of a native alert is not under the page: the bridge looks for it here
export function dialogRoots() {
    return [...openDialogs];
}

// like showAlertOptionSelect, which does not give the view of the dialog
async function showOptionSelect({ title, options, current, props }: OptionSelectSpec) {
    const component = (await import('~/components/common/OptionSelect.svelte')).default;
    const rows = options.map((option) => ({ boxType: 'circle', type: 'checkbox', value: option.data === current, ...option }));
    const info = resolveComponentElement(component, {
        onClose: (result) => view.bindingContext.closeCallback(result),
        onCheckBox: (item) => view.bindingContext.closeCallback(item),
        trackingScrollView: 'collectionView',
        autoSizeListItem: true,
        height: options.length * ROW_HEIGHT,
        options: rows,
        selectedIndex: rows.findIndex((row) => row.value),
        ...props
    });
    const view: View = info.element.nativeView;
    openDialogs.add(view);
    try {
        const result = await alert({ view, okButtonText: 'Cancel', ...(title ? { title } : {}) });
        return result?.data === undefined ? { dismissed: true } : { picked: result.data };
    } finally {
        openDialogs.delete(view);
        info.element.nativeElement._tearDownUI();
        info.viewInstance.$destroy();
    }
}

export const agentTools: Record<string, ToolEntry> = {
    'ui.showOptionSelect': {
        description: 'Opens the OptionSelect alert: ({ title?, options: [{ title, data }], current?, props? }). Returns at once, read the pick with ui.optionSelectResult.',
        handler: (spec: OptionSelectSpec) => {
            pending = showOptionSelect(spec);
            return { opened: spec.options.length };
        }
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
