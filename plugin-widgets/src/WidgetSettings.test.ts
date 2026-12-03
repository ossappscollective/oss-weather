import { describe, expect, it } from 'vitest';
import { resolveWidgetSettings } from './WidgetSettings';

describe('resolveWidgetSettings', () => {
    it('lets instance override kind override global', () => {
        const result = resolveWidgetSettings({ backgroundOpacity: 80, fontScale: 120, color: '#111111' }, { backgroundOpacity: 50, fontScale: 150 }, { backgroundOpacity: 20 });
        expect(result).toEqual({ backgroundOpacity: 20, fontScale: 150, color: '#111111' });
    });

    it('inherits the keys a layer does not set', () => {
        expect(resolveWidgetSettings({ fontScale: 130 }, {}, { transparent: true })).toEqual({ fontScale: 130, transparent: true });
    });

    it('keeps falsy overrides', () => {
        expect(resolveWidgetSettings({ transparent: true, backgroundOpacity: 80 }, undefined, { transparent: false, backgroundOpacity: 0 })).toEqual({ transparent: false, backgroundOpacity: 0 });
    });

    it('handles missing layers', () => {
        expect(resolveWidgetSettings()).toEqual({});
        expect(resolveWidgetSettings(undefined, { fontScale: 90 }, null)).toEqual({ fontScale: 90 });
    });
});
