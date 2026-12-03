import { describe, expect, it } from 'vitest';
import { safeJSONParse } from './safeJSONParse';

describe('safeJSONParse', () => {
    it('parses valid JSON', () => {
        expect(safeJSONParse('{"a":1}', {})).toEqual({ a: 1 });
    });

    it('returns the fallback on invalid JSON', () => {
        expect(safeJSONParse('{oops', { fallback: true })).toEqual({ fallback: true });
    });

    it('returns the fallback on empty or missing data', () => {
        expect(safeJSONParse('', {})).toEqual({});
        expect(safeJSONParse(null, [])).toEqual([]);
        expect(safeJSONParse(undefined, 'none')).toBe('none');
    });
});
