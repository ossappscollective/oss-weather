# NativeScript — working agreement

Shared agent docs, skills and path-scoped rules live in the `tools` submodule — index in [`tools/agents/README.md`](../tools/agents/README.md). This file holds only what is specific to this app.

@../tools/agents/principles.md

@../tools/agents/running-the-app.md

## Repo facts

Things the shared skills cannot derive; they point here.

- **Default branch**: `main`. On a fork, rebase onto `upstream/main`.
- **Commits**: Conventional Commits, enforced by the `@commitlint/config-conventional` config inline in `package.json`. No local hook: commitlint runs in CI. Platform-specific changes use exactly the scope `ios` or `android` (release notes filter on it). Type/scope vocabulary: derive it from `git log`, as the `commit` skill says.
- **Pull requests**: draft, English. The repo has no PR template, so `open-pr` writes a clean default body.
- **Tests**: **Vitest** — `yarn test` or `yarn test:watch`. Isolate with `npx vitest run <path>` or `-t '<name>'`; `yarn vitest` fails on Yarn 4, so use `npx` for the binary. Config is [`vitest.config.mts`](../vitest.config.mts) (`~`/`@shared` aliases, node environment); tests are `app/**/*.test.ts`. There is no CI workflow running them yet. Example of mocking NativeScript imports: `app/modules/providers/openmeteo/om.test.ts`; example of a `.svelte` + logic `.ts` pair: `TidesChartView.svelte` + `TidesChart.ts`.
- **Types / lint**: `yarn svelte-check` (a real script); `npx eslint <files>` (flat config [`eslint.config.mjs`](../eslint.config.mjs); typed linting runs out of memory at the default heap, so prefix `NODE_OPTIONS=--max-old-space-size=12000`); Prettier is enforced ([`.prettierrc.js`](../.prettierrc.js)). `yarn lint:ratchet` (svelte 5 migration, see `tools/agents/rules/svelte.md`) fails on a new legacy-svelte, `!`, `as` or single-letter-name violation; after fixing some, run it with `--prune-suppressions` and commit `eslint-suppressions.json`. `yarn svelte-check` is red on this branch until svelte-native 5 types accept the lowercased attributes (see PR).
- **Running**: `.env.ci` sets `APP_ID` (bundle id on iOS, application id on Android). Settings live in `NSUserDefaults` / SharedPreferences through `@nativescript-community/preferences`; `app/variables.ts` reacts to them. Native run needs the git submodules + native toolchain (see `Readme.md` "Building Setup").

## Repo layout

**OSS Weather**: a **svelte-native** app (`@nativescript-community/svelte-native`, `@akylas/nativescript`) showing forecasts from several providers. Package manager is **yarn 4 (Berry)** — npm breaks the `portal:` local deps, so always use `yarn`. Yarn workspaces: `./`, `./map`, `./plugin-widgets`; no nx / lerna. Entry: `app/main.ts` (`package.json` `main`), which registers the modules by hand.

- `app/modules/` — weather providers (`providers/<id>/`: openmeteo, meteofrance, accuweather, openweathermap, meteoconsult, atmo) and optional features (`features/`: metar, meteoblue), each with a `module.ts` registered in `main.ts`. Read [`app/modules/README.md`](../app/modules/README.md) before adding or removing one.
- `app/components/` — the `.svelte` screens/charts (`DailyPage`, `HourlyChartView`, `TidesChartView`, `RadarWidgetView`, …) and subfolders `astronomy/`, `common/`, `compare/`, `settings/`. Logic split out of a view sits next to it (`TidesChart.ts` + its test). Platform-specific logic uses `.android.ts` / `.ios.ts`.
- `app/services/` — `weatherData.ts` (forecast fetch/cache), `airQualityData.ts`, `api.ts`, `icon.ts`, `gadgetbridge.ts`, `providers/` (provider factory).
- `app/variables.ts` — the app-wide **svelte stores** (units, font scale, layout…) and the handler that updates them when a preference changes. `app/helpers/` (formatter, locale, units, favorites, theme, constants), `app/utils/` (by topic: `charts/`, `design/`, `settings/`, `time/`, `ui/`, `weather/`), `app/i18n/`, `app/themes/`, `app/receivers/` (Android command intent) + `app/android/` (activity, floating activity), `app/timezone/` (timezone data).
- `map/` — a separate svelte web app (own webpack) built into `app/assets/map/`, shown in a webview by `SelectPositionOnMap`; `plugin-widgets/` — native widgets (ignored on iOS in `nativescript.config.js`); `docs/` — the VitePress documentation site; `fastlane/` — store metadata and release changelog.

Native/support: `App_Resources/`, and the `tools` git submodule (shared app tooling and agent docs). Sentry is available but gated behind `NS_SENTRY=1` / `.sentry` build variants.

## Library documentation

Use the Context7 MCP when you need library/API/framework documentation, setup, or configuration steps — don't wait to be asked. Exception: for NativeScript itself, prefer this repo's source and the `Readme.md`.
