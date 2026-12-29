# Integrations: QUERY_WEATHER and QUERY_PROVIDERS

Other apps (Tarn, a watch companion, ...) can ask this app for a forecast with an explicit broadcast. The request goes to this package only (`setPackage`), the answer goes back to the package named in the `package` extra only. Requests are answered exactly once and always carry the `id` of the request. Any app that holds the `<APP_ID>.broadcast` permission can ask (it is a `normal` permission: anyone who requests it in their manifest gets it), so treat the position in the request as shared with this app only, and the answer as personal data.

`apiVersion` of this contract: **1** (see `app/receivers/queryRequest.ts`). Adding an extra or an answer field does not change it.

## QUERY_WEATHER

Action `<APP_ID>.QUERY_WEATHER`. Extras:

| Extra | Type | Meaning |
|---|---|---|
| `id` | string | echoed in the answer (random, at most 128 characters) |
| `package` | string | package that gets the answer; without it nothing is sent |
| `lat`, `lon` | float | the place; both or none. None: the place the app shows now (`no_location` if it has none) |
| `provider` | string | provider id from `QUERY_PROVIDERS`; absent: the app's own selection |
| `model` | string | a model id of that provider |
| `force_model` | boolean | ask for that model alone instead of adding it to the provider's best match |
| `aqi_provider`, `marine_provider` | string | provider ids for the air quality and marine parts (the app's own selection when absent) |
| `include` | string | comma list of `aqi`, `marine`, `minutely`, `alerts` |
| `name`, `timezone` | string | name and IANA zone of the place: with them the position is not reverse-geocoded or looked up |
| `ignore_cache`, `max_age` | boolean, int (seconds, at most 6 h) | cache control of the provider answer |

Answer on `<APP_ID>.QUERY_WEATHER_RESULT` with `id` and either:

- `weather`: JSON text, the items of the app (item 0 is now plus the hours, the items after it are the days). With `include=aqi` the items also carry what the air quality provider gave: `aqi` (a number on the scale named in the envelope), `pollutants` (`{ pm2_5: { unit, value } }`) and, with providers that have them, `pollens`. With `include=marine` the day items carry `tides`.
- `payload`: JSON text, the envelope: `schema`, `apiVersion`, `provider`, `model`, `aqiProvider`, `marineProvider`, `location` (`name`, `lat`, `lon`, `timezone`, `timezoneOffset` in seconds), `attribution` (`name`, `url`, `license`; show it next to the data), `aqi` and `tides`: `[{ time (ms), height (metres above mean sea level), type: "high"|"low", coef? }]`, flat, oldest first; `[]` means asked and none (inland), absent means not asked or not available.

  `aqi` is the air quality part, from the provider as it gave it (the app computes no index for a caller and converts nothing):
  `{ provider, scale, current?, hourly, pollutants? }`. `scale` is the id of the scale of the values (`oss` today: see below). `current` is `{ time (ms), value }`, the current item, or without one the last hour that is not after now. `hourly` is `[{ time (ms), value }]`, oldest first, the hours that have a value (the same numbers as the `aqi` of the items). `pollutants` is `{ <key>: { value, unit } }` for `current`, with the unit of the item (`μg/m³`, but `mg/m³` for `co`); keys are `pm2_5`, `pm10`, `o3`, `no2`, `so2`, `co`, `no`, `nh3`. `aqi` is absent when it was not asked, when the provider has no data for the place (a regional provider outside its region) or when it failed; the forecast is answered anyway.

  Scale ids. `oss`: the index of the app, worst of the O3, NO2, PM10 and PM2.5 sub-indexes, each concentration mapped piecewise-linearly from the Plume 2023 thresholds to 0, 20, 50, 100, 150, 250 and linearly beyond (open ended); the app shows its bands at 0, 20, 40, 60, 80 and 100. It is neither the European (EAQI) nor the US EPA index. A provider that reports another index names it in its catalog `aqi.scale` and in the answer; a caller that wants a regional scale converts from `pollutants`.
- or `error` (the code) and `error_code`: `unknown_provider`, `needs_api_key`, `unsupported_location`, `unsupported_request`, `no_location`, `internal`. The text never contains the place.

An optional part (air quality, marine) that fails is left out; the forecast is still answered. A request that is not finished after about 45 seconds is answered with `internal`.

Before this contract the only extras were `id`, `package`, `lat` and `lon`, and `error` held the text of the exception. It now holds the same short code as `error_code`; read `error_code`.

## QUERY_PROVIDERS

Action `<APP_ID>.QUERY_PROVIDERS`, extras `id` and `package`. Answer on `<APP_ID>.QUERY_PROVIDERS_RESULT`: `id` and `catalog` (JSON text, a few KB):

```json
{ "apiVersion": 1, "appVersionCode": 123,
  "defaults": { "weather": "openmeteo", "aqi": "openmeteo", "marine": "openmeteo", "model": "best_match" },
  "providers": [ { "id": "openmeteo", "name": "Open-Meteo", "kinds": ["weather", "aqi", "marine"],
    "requiresApiKey": false, "hasApiKey": true,
    "models": [ { "id": "best_match", "name": "Best match" } ], "defaultModel": "best_match",
    "capabilities": { "aqi": true, "marine": true },
    "aqi": { "scale": "oss", "coverage": "global", "pollutants": ["pm10", "pm2_5", "co", "no2", "so2", "o3"], "pollens": true } },
    { "id": "atmo", "name": "Atmo", "kinds": ["aqi"], "requiresApiKey": false, "hasApiKey": true,
    "capabilities": { "aqi": true, "marine": false },
    "aqi": { "scale": "oss", "coverage": "regional", "coverageNote": "Auvergne-Rhone-Alpes, France", "pollutants": ["pm10", "pm2_5", "no2", "o3"], "pollens": false } } ] }
```

A provider with `requiresApiKey` and without `hasApiKey` answers `needs_api_key`. Models are listed for the weather kind only; models of the air quality and marine kinds are not offered yet. A provider of the `aqi` kind has an `aqi` section: `scale` (id of the scale of its values), `coverage` (`global` or `regional`, with a `coverageNote` for a regional one), `pollutants` (keys it gives; for a regional provider at least these) and `pollens`. Air quality is chosen like marine: a provider id in `aqi_provider`, `include=aqi`, the part in the answer.

## Versioning and older apps

- `apiVersion` is in the `QUERY_PROVIDERS` catalog and in the `payload` envelope. It is bumped only when an extra or a field changes meaning; adding an extra or a field does not bump it. A caller reads a version it does not know as the newest one it knows and ignores fields it does not know. The app ignores extras it does not know.
- An app from before this contract does not know `QUERY_PROVIDERS` and never answers it: a caller treats the timeout as "no catalog" and sends only `id`, `package`, `lat` and `lon`. It does not send `provider`, `model` and the other extras to such an app (they would be ignored, and the answer would silently come from the app's own selection).
- Such an app also sends no `payload`: a caller falls back to the `timezone` and `timezoneOffset` (whole hours) of the items, and has no attribution or tides.
- A caller can cache the catalog per `appVersionCode`.
- The `providers[].capabilities` object lists `aqi` and `marine`; a missing key is `false`.
