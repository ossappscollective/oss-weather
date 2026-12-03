import { describe, expect, it } from 'vitest';
import en from './en.json';
import es from './es.json';

// `clear` is the clear-sky weather condition, `clear_action` the settings button (#681)
describe('clear translations', () => {
    it('keeps the weather condition and the button apart', () => {
        expect(es.clear).toBe('Despejado');
        expect(es.clear_action).toBe('Limpiar');
        expect(en.clear_action).toBe('Clear');
    });
});
