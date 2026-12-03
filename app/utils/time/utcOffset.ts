const BUCKET = 15 * 60 * 1000;
// DST transitions are the only time the offset changes: no need to ask native for each timestamp
const cache = new Map<string, number>();

/**
 * UTC offset in hours of a timezone id at a given time (it changes with DST)
 */
export function getTimezoneOffset(timezone: string, timestamp = Date.now()) {
    const key = `${timezone}|${Math.floor(timestamp / BUCKET)}`;
    let offset = cache.get(key);
    if (offset === undefined) {
        offset = __ANDROID__
            ? java.util.TimeZone.getTimeZone(timezone).getOffset(timestamp) / 3600000
            : NSTimeZone.alloc().initWithName(timezone).secondsFromGMTForDate(new Date(timestamp)) / 3600;
        cache.set(key, offset);
    }
    return offset;
}
