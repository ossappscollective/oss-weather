const sveltePreprocess = require('svelte-preprocess');
const { svelteNativePreprocess } = require('@nativescript-community/svelte-native/preprocess');
const { existsSync } = require('fs');
const { resolve } = require('path');

let customPreprocess;
const customPath = resolve('./svelte.config.custom.js');
if (existsSync(customPath)) {
    customPreprocess = require(customPath);
}
// this can be called either through svelte-loader where we want either __ANDROID__ or __IOS__ to be defined but not both
// or through svelte-check where we want both so everything is checked
const webpack_env = process.env['NATIVESCRIPT_WEBPACK_ENV']
    ? JSON.parse(process.env['NATIVESCRIPT_WEBPACK_ENV'])
    : {
          production: false,
          android: true,
          ios: true
      };

module.exports = {
    compilerOptions: {
        // `ios:` / `android:` prefixed attributes are how the platform specific ones are written; the svelte language server reads this too
        warningFilter: (warning) => warning.code !== 'attribute_illegal_colon',
        css: 'external',
        experimental: {
            customRenderer: '@nativescript-community/svelte-native/dom/renderer'
        }
    },
    preprocess: [
        sveltePreprocess({
            replace: [
                [/PRODUCTION/g, !!webpack_env.production],
                [/__ANDROID__/g, !!webpack_env.android],
                [/__IOS__/g, !!webpack_env.ios]
            ].concat(customPreprocess?.replace || []),
            typescript: {
                // components shipped by plugins (node_modules/.../svelte5) have no tsconfig of their own
                tsconfigFile: resolve('./tsconfig.json'),
                compilerOptions: {
                    verbatimModuleSyntax: true,
                    target: 'es2020'
                }
            }
        }),
        svelteNativePreprocess()
    ]
};
