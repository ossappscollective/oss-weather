// the data model requires fields a provider does not fill: start from an empty object
export function blank<T>(): T {
    return Object.create(Object.prototype);
}
