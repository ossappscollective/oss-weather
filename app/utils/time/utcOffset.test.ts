import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Europe/Berlin: +2h until 2026-10-25 01:00 UTC, +1h after
const DST_END = Date.UTC(2026, 9, 25, 1);
const getOffset = vi.fn((timestamp: number) => (timestamp < DST_END ? 7200000 : 3600000));

beforeEach(() => {
    vi.resetModules();
    getOffset.mockClear();
    vi.stubGlobal('__ANDROID__', true);
    vi.stubGlobal('java', { util: { TimeZone: { getTimeZone: () => ({ getOffset }) } } });
});
afterEach(() => {
    vi.unstubAllGlobals();
});

describe('getTimezoneOffset', () => {
    it('gives the offset at the given timestamp, not at now', async () => {
        const { getTimezoneOffset } = await import('./utcOffset');
        expect(getTimezoneOffset('Europe/Berlin', Date.UTC(2026, 9, 1, 12))).toBe(2);
        expect(getTimezoneOffset('Europe/Berlin', Date.UTC(2026, 10, 26, 12))).toBe(1);
    });
    it('does not query native again for the same timezone and time bucket', async () => {
        const { getTimezoneOffset } = await import('./utcOffset');
        const timestamp = Date.UTC(2026, 10, 26, 12);
        getTimezoneOffset('Europe/Berlin', timestamp);
        getTimezoneOffset('Europe/Berlin', timestamp + 60000);
        expect(getOffset).toHaveBeenCalledTimes(1);
    });
    it('queries native again for another timezone', async () => {
        const { getTimezoneOffset } = await import('./utcOffset');
        const timestamp = Date.UTC(2026, 10, 26, 12);
        getTimezoneOffset('Europe/Berlin', timestamp);
        getTimezoneOffset('Asia/Tokyo', timestamp);
        expect(getOffset).toHaveBeenCalledTimes(2);
    });
});
