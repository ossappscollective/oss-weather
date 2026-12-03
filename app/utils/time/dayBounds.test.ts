import { describe, expect, it, vi } from 'vitest';
import { endOfDay, inTimezone, startOfDay } from './dayBounds';

// Europe/Berlin: +2h until 2026-10-25 01:00 UTC, +1h after
const DST_END = Date.UTC(2026, 9, 25, 1);
vi.mock('./utcOffset', () => ({ getTimezoneOffset: (_timezone: string, timestamp: number) => (timestamp < DST_END ? 2 : 1) }));

const timestamp = Date.UTC(2026, 9, 22, 23, 30);

describe('startOfDay', () => {
    it('starts the day in the given timezone offset (minutes)', () => {
        expect(startOfDay(timestamp, 120).valueOf()).toBe(Date.UTC(2026, 9, 22, 22));
    });
    it('uses the device timezone when the location has no offset', () => {
        expect(startOfDay(timestamp, undefined).valueOf()).toBe(new Date(timestamp).setHours(0, 0, 0, 0));
    });
});

describe('endOfDay', () => {
    it('ends the day in the given timezone offset (minutes)', () => {
        expect(endOfDay(timestamp, 120).valueOf()).toBe(Date.UTC(2026, 9, 23, 21, 59, 59, 999));
    });
    it('uses the device timezone when the location has no offset', () => {
        expect(endOfDay(timestamp, undefined).valueOf()).toBe(new Date(timestamp).setHours(23, 59, 59, 999));
    });
});

describe('timezone id', () => {
    it('uses the offset at each timestamp, summer then winter', () => {
        expect(inTimezone(Date.UTC(2026, 9, 1, 12), 'Europe/Berlin').hour()).toBe(14);
        expect(inTimezone(Date.UTC(2026, 10, 26, 12), 'Europe/Berlin').hour()).toBe(13);
    });
    it('starts the day with the offset of the day start, not the one of the timestamp', () => {
        // 2026-10-25 is 25h long: it starts in +2h (22:00 UTC on the 24th) and the timestamp is already in +1h
        expect(startOfDay(Date.UTC(2026, 9, 25, 12), 'Europe/Berlin').valueOf()).toBe(Date.UTC(2026, 9, 24, 22));
        expect(startOfDay(Date.UTC(2026, 10, 26, 12), 'Europe/Berlin').valueOf()).toBe(Date.UTC(2026, 10, 25, 23));
    });
    it('ends the day with the offset of the day end', () => {
        // the 24th ends in +2h at 22:00 UTC, but a timestamp after the switch day must end in +1h
        expect(endOfDay(Date.UTC(2026, 9, 24, 12), 'Europe/Berlin').valueOf()).toBe(Date.UTC(2026, 9, 24, 21, 59, 59, 999));
        expect(endOfDay(Date.UTC(2026, 9, 25, 12), 'Europe/Berlin').valueOf()).toBe(Date.UTC(2026, 9, 25, 22, 59, 59, 999));
    });
});
