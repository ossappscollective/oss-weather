// (com as any).tns.Runtime.getCurrentRuntime().enableVerboseLogging();
// we need to use lat lon
// first: sets the Mac Catalyst app delegate before plugins create their own
import { startWindowHelper } from '@shared/utils/window';
// the default color theme must be stored before the shared theme module reads it
import '~/helpers/defaultColorTheme';
import { install as installGestures } from '@nativescript-community/gesturehandler';
import { setGeoLocationKeys } from '@nativescript-community/gps';
import { svelteNative } from '@nativescript-community/svelte-native';
import { FrameElement, NativeElementPropType, PageElement, registerElement, registerNativeViewElement } from '@nativescript-community/svelte-native/dom';
import { installMixins as installUIMixins } from '@nativescript-community/systemui';
import { overrideSpanAndFormattedString } from '@nativescript-community/text';
import SwipeMenuElement from '@nativescript-community/ui-collectionview-swipemenu/svelte';
import CollectionViewElement from '@nativescript-community/ui-collectionview/svelte5';
import DrawerElement from '@nativescript-community/ui-drawer/svelte';
import { ImageViewTraceCategory, initialize } from '@nativescript-community/ui-image';
import { Label } from '@nativescript-community/ui-label';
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
    registerNativeViewElement('image', () => require('@nativescript-community/ui-image').Img);
    // registerNativeViewElement('scrollview', () => NestedScrollView);
    registerNativeViewElement('StackLayout', () => require('@nativescript/core').StackLayout);
    registerNativeViewElement('wraplayout', () => require('@nativescript/core').WrapLayout);
    registerNativeViewElement('slider', () => require('@nativescript-community/ui-slider').Slider, null, {}, { override: true });
    registerNativeViewElement('awebview', () => require('@nativescript-community/ui-webview').AWebView);
    registerNativeViewElement('gesturerootview', () => require('@nativescript-community/gesturehandler').GestureRootView);

    registerNativeViewElement('span', () => require('@nativescript/core').Span);
    registerNativeViewElement('textview', () => require('@nativescript-community/ui-textview').TextView, null, {}, { override: true });
    registerNativeViewElement('textfield', () => require('@nativescript-community/ui-textfield').TextField, null, {}, { override: true });
    registerNativeViewElement('mdbutton', () => require('@nativescript-community/ui-button').Button);
    registerNativeViewElement('progress', () => require('@nativescript-community/ui-progress').Progress);
    registerNativeViewElement('Switch', () => require('@nativescript-community/ui-switch').Switch);
    registerNativeViewElement('label', (): any => Label, null, {}, { override: true });
    registerNativeViewElement('activityIndicator', () => require('@nativescript-community/ui-activityindicator').ActivityIndicator);
    registerNativeViewElement('linechart', () => require('@nativescript-community/ui-chart/charts/LineChart').LineChart);
    registerNativeViewElement('scatterchart', () => require('@nativescript-community/ui-chart/charts/ScatterChart').ScatterChart);
    registerNativeViewElement('combinedchart', () => require('@nativescript-community/ui-chart/charts/CombinedChart').CombinedChart);
    registerNativeViewElement('lottie', () => require('@nativescript-community/ui-lottie').LottieView);
    registerNativeViewElement('pullrefresh', () => require('@nativescript-community/ui-pulltorefresh').PullToRefresh);
    registerNativeViewElement('canvasview', () => require('@nativescript-community/ui-canvas').CanvasView);
    registerNativeViewElement('line', () => require('@nativescript-community/ui-canvas/shapes/line').default);
    registerNativeViewElement('rectangle', () => require('@nativescript-community/ui-canvas/shapes/rectangle').default);
    registerNativeViewElement('canvaslabel', () => require('@nativescript-community/ui-canvaslabel').CanvasLabel);
    registerNativeViewElement('cspan', () => require('@nativescript-community/ui-canvaslabel').Span);
    registerNativeViewElement('cgroup', () => require('@nativescript-community/ui-canvaslabel').Group);
    registerNativeViewElement('checkbox', () => require('@nativescript-community/ui-checkbox').CheckBox);
    registerNativeViewElement('zoomimage', () => require('@nativescript-community/ui-zoomimage').ZoomImg);
    DrawerElement.register();
    CollectionViewElement.register();
    SwipeMenuElement.register();
    PagerElement.register();
    registerNativeViewElement('segmentedbar', () => require('@nativescript-community/ui-segmentedbar').SegmentedBar, null, { items: NativeElementPropType.Array });
    registerNativeViewElement('segmentedbaritem', () => require('@nativescript-community/ui-segmentedbar').SegmentedBarItem, 'items');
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
