import leaflet from 'leaflet';
import * as Util from 'leaflet/src/core/Util';
import * as DomUtil from 'leaflet/src/dom/DomUtil';

async function fetchImage(url, callback, headers, abort, requests) {
    const _headers = {};
    if (headers) {
        headers.forEach((header) => {
            _headers[header.header] = header.value;
        });
    }
    const controller = new AbortController();
    const signal = controller.signal;
    if (abort) {
        abort.subscribe(() => {
            controller.abort();
        });
    }

    const request = {
        url,
        controller
    };
    requests.push(request);

    fetch(url, {
        method: 'GET',
        headers: _headers,
        mode: 'cors',
        signal
    })
        .then(async (response) => {
            const blob = await response.blob();
            callback(blob);
        })
        .catch(() => {});
}

declare class WMSHeaderClass extends leaflet.TileLayer.WMS {
    constructor(baseUrl: string, options: leaflet.WMSOptions, header: { header: string; value: string }[], abort?: any, results?: any);
}
export const WMSHeader = leaflet.TileLayer.WMS.extend({
    initialize(url, options, headers, abort) {
        //@ts-ignore
        leaflet.TileLayer.WMS.prototype.initialize.call(this, url, options);
        this.headers = headers;
        this.abort = abort;
        this.requests = [];
    },
    createTile(coords, done) {
        const url = this.getTileUrl(coords);
        const img = document.createElement('img');
        img.setAttribute('role', 'presentation');
        img.setAttribute('data-url', url);

        fetchImage(
            url,
            (resp) => {
                const reader = new FileReader();
                reader.onload = () => {
                    if (typeof reader.result === 'string') {
                        img.src = reader.result;
                    }
                };
                reader.readAsDataURL(resp);
                done(null, img);
            },
            this.headers,
            this.abort,
            this.requests
        );
        return img;
    },
    _abortLoading() {
        for (const tileKey in this._tiles) {
            if (this._tiles[tileKey].coords.z !== this._tileZoom) {
                // try {
                const tile = this._tiles[tileKey].el;

                tile.onload = Util.falseFn;
                tile.onerror = Util.falseFn;

                const url = tile.getAttribute('data-url');
                const requestIndex = this.requests.findIndex((request) => request && request.url === url);
                if (requestIndex >= 0) {
                    this.requests[requestIndex].controller.abort('cancel');

                    tile.src = Util.emptyImageUrl;
                    DomUtil.remove(tile);
                    delete this._tiles[tileKey];
                    delete this.requests[requestIndex];
                }
                // } catch (error) {}
            }
        }
    }
});

export function wmsHeader(url, options, headers, abort) {
    //@ts-ignore
    const layer: WMSHeaderClass = new WMSHeader(url, options, headers, abort);
    return layer;
}
