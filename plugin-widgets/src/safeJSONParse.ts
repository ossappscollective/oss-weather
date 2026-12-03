export function safeJSONParse<T>(data: string | null | undefined, fallback: T): T {
    if (data) {
        try {
            return JSON.parse(data);
        } catch (error) {}
    }
    return fallback;
}
