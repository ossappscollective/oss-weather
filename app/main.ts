// (com as any).tns.Runtime.getCurrentRuntime().enableVerboseLogging();
// we need to use lat lon
// first: sets the Mac Catalyst app delegate before plugins create their own
import { startWindowHelper } from '@shared/utils/window';
// the default color theme must be stored before the shared theme module reads it
import '~/helpers/defaultColorTheme';
import { install as installGestures } from '@nativescript-community/gesturehandler';
import { setGeoLocationKeys } from '@nativescript-community/gps';
import { svelteNative } from '@nativescript-community/svelte-native';
import { FrameElement, PageElement, registerElement, registerNativeViewElement } from '@nativescript-community/svelte-native/dom';
import { installMixins as installUIMixins } from '@nativescript-community/systemui';
import { overrideSpanAndFormattedString } from '@nativescript-community/text';
import SwipeMenuElement from '@nativescript-community/ui-collectionview-swipemenu/svelte5';
import CollectionViewElement from '@nativescript-community/ui-collectionview/svelte5';
import DrawerElement from '@nativescript-community/ui-drawer/svelte5';
import { register as registerActivityIndicator } from '@nativescript-community/ui-activityindicator/svelte5';
import { register as registerButton } from '@nativescript-community/ui-button/svelte5';
import { register as registerCanvas } from '@nativescript-community/ui-canvas/svelte5';
import { register as registerCanvasLabel } from '@nativescript-community/ui-canvaslabel/svelte5';
import { register as registerChart } from '@nativescript-community/ui-chart/svelte5';
import { register as registerCheckBox } from '@nativescript-community/ui-checkbox/svelte5';
import { register as registerGestureRootView } from '@nativescript-community/gesturehandler/svelte5';
import { ImageViewTraceCategory, initialize } from '@nativescript-community/ui-image';
import { register as registerImage } from '@nativescript-community/ui-image/svelte5';
import { register as registerLabel } from '@nativescript-community/ui-label/svelte5';
import { register as registerLottie } from '@nativescript-community/ui-lottie/svelte5';
import { register as registerProgress } from '@nativescript-community/ui-progress/svelte5';
import { register as registerPullRefresh } from '@nativescript-community/ui-pulltorefresh/svelte5';
import { register as registerSegmentedBar } from '@nativescript-community/ui-segmentedbar/svelte5';
import { register as registerSlider } from '@nativescript-community/ui-slider/svelte5';
import { register as registerSwitch } from '@nativescript-community/ui-switch/svelte5';
import { register as registerTextField } from '@nativescript-community/ui-textfield/svelte5';
import { register as registerTextView } from '@nativescript-community/ui-textview/svelte5';
import { register as registerWebView } from '@nativescript-community/ui-webview/svelte5';
import { register as registerZoomImage } from '@nativescript-community/ui-zoomimage/svelte5';
// attributes the plugins add to every element (View, Span): typings only
import type {} from '@nativescript-community/text/svelte5';
import type {} from '@nativescript-community/ui-core/svelte5';
import { install as installBottomSheets } from '@nativescript-community/ui-bottomsheet';
import { CornerFamily, installMixins, themer } from '@nativescript-community/ui-core';
import PagerElement from '@nativescript-community/ui-pager/svelte5';
import { Application, ApplicationSettings, Trace, Utils } from '@nativescript/core';
import { init as sharedInit } from '@shared/index';
import { startSentry } from '@shared/utils/sentry';
import WeatherPage from '~/components/WeatherPage.svelte';
import { lc } from '~/helpers/locale';
import { start as startThemeHelper } from '~/helpers/theme';
import { start as startDesignStyleClass } from '~/helpers/designStyleClass';
import { start as startModernTheme } from '~/helpers/modernTheme';
import { fixFontCloneTypeface } from '~/helpers/fontClone';
import { installVariableFontWeights } from '~/helpers/variableFont';
import { start as startDefaultFont } from '~/helpers/defaultFont';

import metar from '~/modules/features/metar/module';
import meteoblue from '~/modules/features/meteoblue/module';
import accuweather from '~/modules/providers/accuweather/module';
import atmo from '~/modules/providers/atmo/module';
import meteoconsult from '~/modules/providers/meteoconsult/module';
import meteofrance from '~/modules/providers/meteofrance/module';
import openmeteo from '~/modules/providers/openmeteo/module';
import openweathermap from '~/modules/providers/openweathermap/module';
import { assertModulesPresent, registerModule } from '~/modules/registry';
import { networkService } from './services/api';
import { navigate } from '@shared/utils/svelte/ui';
import { SETTINGS_ENABLE_CRASH_REPORT } from '~/helpers/constants';

// to remove a module, drop its import and entry here, then delete its folder
[openmeteo, meteofrance, openweathermap, accuweather, atmo, meteoconsult, metar, meteoblue].forEach(registerModule);
// the default provider, its weather codes feed the METAR overlay
assertModulesPresent(['openmeteo']);

try {
    const shouldEnableSentry = ApplicationSettings.getBoolean(SETTINGS_ENABLE_CRASH_REPORT, PLAY_STORE_BUILD);
    if (shouldEnableSentry) {
        startSentry();
    }
    setGeoLocationKeys('lat', 'lon', 'altitude');
    installGestures(true);
    fixFontCloneTypeface();
    installVariableFontWeights();
    startDefaultFont();
    overrideSpanAndFormattedString();
    installMixins();
    installUIMixins();
    installBottomSheets();
    const imagePipelineOptions: any = { isDownsampleEnabled: true, useOkhttp: true };
    initialize(imagePipelineOptions);

    registerElement('Frame', () => new FrameElement());
    registerElement('Page', () => new PageElement());
    registerNativeViewElement('AbsoluteLayout', () => require('@nativescript/core').AbsoluteLayout);
    registerNativeViewElement('scrollview', () => require('@nativescript/core').ScrollView);
    registerNativeViewElement('GridLayout', () => require('@nativescript/core').GridLayout);
    // registerNativeViewElement('scrollview', () => NestedScrollView);
    registerNativeViewElement('StackLayout', () => require('@nativescript/core').StackLayout);
    registerNativeViewElement('wraplayout', () => require('@nativescript/core').WrapLayout);
    registerNativeViewElement('span', () => require('@nativescript/core').Span);
    registerActivityIndicator();
    registerButton();
    registerCanvas();
    registerCanvasLabel();
    registerChart();
    registerCheckBox();
    registerGestureRootView();
    registerImage();
    registerLabel();
    registerLottie();
    registerProgress();
    registerPullRefresh();
    registerSegmentedBar();
    registerSlider();
    registerSwitch();
    registerTextField();
    registerTextView();
    registerWebView();
    registerZoomImage();
    DrawerElement.register();
    CollectionViewElement.register();
    SwipeMenuElement.register();
    PagerElement.register();
    if (__IOS__ && PLAY_STORE_BUILD) {
        import('@shared/utils/inapp-purchase').then((inapp) => inapp.init());
    }

    // Trace.addCategories(DomTraceCategory);
    // Trace.addCategories(Trace.categories.NativeLifecycle);
    // Trace.addCategories(Trace.categories.All);
    // Trace.addCategories(ChartTraceCategory);
    // Trace.addCategories(ImageViewTraceCategory);
    // Trace.enable();
    // on startup we need to ensure theme is loaded because of a mixin
    // on startup we need to say what we are using

    Application.on(Application.launchEvent, async () => {
        startThemeHelper();
        startDesignStyleClass();
        startModernTheme();
        startWindowHelper({ refreshMenuTitle: lc('refresh') });
    });
    Application.on(Application.exitEvent, async () => {
        DEV_LOG && console.log('exitEvent');
        if (WIDGETS) {
            (await import('plugin-widgets')).widgetService.destroy();
        }
    });
    themer.createShape('round', {
        cornerFamily: CornerFamily.ROUNDED,
        cornerSize: {
            value: 0.5,
            unit: '%'
        }
    });
    themer.createShape('none', {
        cornerFamily: CornerFamily.ROUNDED,
        cornerSize: {
            value: 0,
            unit: '%'
        }
    });

    sharedInit();
    networkService.start();
    svelteNative(WeatherPage, {});
    if (__AGENT_BRIDGE__) {
        // development builds only, see tools/agents/agent-bridge.md
        Promise.all([import('@shared/dev/agentBridge'), import('~/dev/agentTools')])
            .then(([{ startAgentBridge }, { agentTools, dismissOverlay, navigateTo }]) =>
                startAgentBridge({ name: 'oss-weather', tools: agentTools, navigate: navigateTo, dismissOverlay, iconFonts: __AGENT_BRIDGE_ICONS__ })
            )
            .catch((error) => console.error('agent bridge failed to start', error, error.stack));
    }

    // setTimeout(async () => {
    // const ConfigWidget = (await import('~/components/settings/ConfigWidget.svelte')).default;
    // navigate({
    //     page: ConfigWidget,
    //     props: {
    //         widgetClass: 'SimpleWeatherWithClockWidget',
    //         widgetId: null,
    //         modalMode: true,
    //         isKindConfig: true
    //     }
    // });
    // }, 400);
} catch (error) {
    console.error(error, error.stack);
}
