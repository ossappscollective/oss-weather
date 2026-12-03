import { describe, expect, it } from 'vitest';
import { generateKotlinFile } from './glance-generator';

describe('generateKotlinFile font scale', () => {
    const kotlin = generateKotlinFile({ name: 'TestWidget', layout: { type: 'label', text: 'hi', fontSize: 14 } } as any);

    it('scales text with the fontScale setting, in percent', () => {
        expect(kotlin).toContain('config.settings?.get("fontScale")?.jsonPrimitive?.floatOrNull ?: 100f');
        expect(kotlin).toMatch(/val fontScaleFactor = .*userFontScale/);
    });

    it('keeps applying the factor to font sizes', () => {
        expect(kotlin).toContain('(14 * fontScaleFactor).sp');
    });
});
