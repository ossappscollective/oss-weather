import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { getTimezoneOffset } from './utcOffset';

dayjs.extend(utc);

type DayInput = number | string | dayjs.Dayjs | Date;
// a timezone id follows DST, a number is a fixed offset
export type TimezoneInput = string | number;

// no timezone: a location without one uses the device timezone
export function inTimezone(timestamp?: DayInput, timezone?: TimezoneInput) {
    if (timezone === undefined) {
        return dayjs(timestamp);
    }
    const time = dayjs.utc(timestamp);
    return time.utcOffset(typeof timezone === 'string' ? getTimezoneOffset(timezone, time.valueOf()) : timezone);
}

const DAY = 24 * 3600000;

// computed on the wall clock of the timezone: dayjs startOf/endOf would go through the device timezone
function dayBound(timestamp: DayInput | undefined, timezone: TimezoneInput | undefined, end: boolean) {
    if (timezone === undefined) {
        return end ? dayjs(timestamp).endOf('d') : dayjs(timestamp).startOf('d');
    }
    const time = inTimezone(timestamp, timezone);
    const wallTime = time.valueOf() + time.utcOffset() * 60000;
    const wallBound = Math.floor(wallTime / DAY) * DAY + (end ? DAY - 1 : 0);
    // a DST switch can happen between the timestamp and the bound: use the offset in effect at the bound
    const offsetAt = (instant: number) => (typeof timezone === 'string' ? getTimezoneOffset(timezone, instant) * 3600000 : time.utcOffset() * 60000);
    const instant = wallBound - offsetAt(wallBound - offsetAt(time.valueOf()));
    return inTimezone(instant, timezone);
}

export function startOfDay(timestamp?: DayInput, timezone?: TimezoneInput) {
    return dayBound(timestamp, timezone, false);
}

export function endOfDay(timestamp?: DayInput, timezone?: TimezoneInput) {
    return dayBound(timestamp, timezone, true);
}
