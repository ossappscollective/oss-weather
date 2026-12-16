import { describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { evaluateMapboxExpression, generateWidgetSvelte } from './nativescript-svelte-generator';

describe('evaluateMapboxExpression item paths', () => {
    it('guards nested item properties that can be missing', () => {
        expect(evaluateMapboxExpression(['get', 'item.wind.value'])).toBe('item.wind?.value');
    });

    it('guards nested item properties in has checks', () => {
        expect(evaluateMapboxExpression(['has', 'item.wind.iconPath'])).toBe('item.wind?.iconPath != null');
    });

    it('keeps single level item properties as is', () => {
        expect(evaluateMapboxExpression(['get', 'item.hour'])).toBe('item.hour');
    });

    it('does not call startsWith on a numeric icon id', () => {
        const src = evaluateMapboxExpression(['get', 'item.iconPath']);
        const iconService = { getIconPath: (iconId: unknown) => `icon:${String(iconId)}` };
        const config = { iconSet: undefined };
        const resolve = (item: { iconPath: unknown }) => new Function('item', 'iconService', 'config', `return ${src}`)(item, iconService, config);
        expect(resolve({ iconPath: 800 })).toBe('icon:800');
        expect(resolve({ iconPath: '/data/icon.png' })).toBe('/data/icon.png');
    });
});

describe('generateWidgetSvelte font scale', () => {
    function generate(layout: object) {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'widget-gen-'));
        const outDir = path.join(dir, 'out');
        try {
            fs.writeFileSync(path.join(dir, 'TestWidget.json'), JSON.stringify(layout));
            generateWidgetSvelte(dir, outDir, 'TestWidget');
            return fs.readFileSync(path.join(outDir, 'TestWidgetView.generated.svelte'), 'utf-8');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    }

    it('scales literal and expression font sizes with the fontScale setting', () => {
        const svelte = generate({
            name: 'TestWidget',
            layout: {
                type: 'column',
                children: [
                    { type: 'label', text: 'a', fontSize: 14 },
                    { type: 'label', text: 'b', fontSize: ['*', ['get', 'size.width'], 0.1] }
                ]
            }
        });
        expect(svelte).toContain('const fontScaleFactor = $derived((config?.settings?.fontScale ?? 100) / 100);');
        expect(svelte).toContain('fontSize={(14) * fontScaleFactor}');
        expect(svelte).toMatch(/fontSize=\{\(.*size\.width.*\) \* fontScaleFactor\}/);
    });
});
