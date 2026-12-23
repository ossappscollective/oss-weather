import { ApplicationSettings, Screen } from '@nativescript/core';
import { prefs } from '~/services/preferences';


export * from '@shared/constants';

export const DATA_VERSION = 1;

export const ALERT_OPTION_MAX_HEIGHT = Screen.mainScreen.heightDIPs * 0.67;

export const SETTINGS_IMPERIAL = 'imperial';
export const SETTINGS_FONTSCALE = 'fontscale';
export const SETTINGS_ENABLE_CRASH_REPORT = 'enable_crash_report';

export const SETTINGS_HOURLY_VIEW_MODE = 'hourly_view_mode';
export const SETTINGS_DAILY_PAGE_HOURLY_MODE = 'daily_page_hourly_mode';
export const SETTINGS_SWIPE_ACTION_BAR_PROVIDER = 'swipe_actionbar_provider';
export const SETTINGS_UNITS = 'units';
export const SETTINGS_METRIC_TEMP_DECIMAL = 'metric_temp_decimal';
export const SETTINGS_METRIC_CM_TO_MM = 'metric_cm_to_mm';
export const SETTINGS_ALWAYS_SHOW_PRECIP_PROB = 'always_show_precip_prob';
export const SETTINGS_FEELS_LIKE_TEMPERATURES = 'feels_like_temperatures';
export const SETTINGS_SHOW_DAILY_IN_CURRENTLY = 'show_daily_in_currently';
export const SETTINGS_SHOW_CURRENT_DAY_DAILY = 'show_current_day_daily';
export const RADAR_WIDGET_CHANGED = 'radar_widget_changed';
export const SETTINGS_RADAR_WIDGET_LAYOUT = 'radar_widget_layout';
export const SETTINGS_RADAR_WIDGET_SHOW = 'radar_widget_show';
export const SETTINGS_RADAR_WIDGET_AUTOLOOP = 'radar_widget_autoloop';
export const SETTINGS_RADAR_WIDGET_BACKGROUND = 'radar_widget_background';
export const SETTINGS_RADAR_WIDGET_SMOOTH = 'radar_widget_smooth';
export const SETTINGS_RADAR_WIDGET_SIZE = 'radar_widget_size';
export const SETTINGS_RADAR_WIDGET_PAST = 'radar_widget_past';
export const SETTINGS_RADAR_WIDGET_FUTURE = 'radar_widget_future';
export const SETTINGS_RADAR_WIDGET_FRAME_DURATION = 'radar_widget_frame_duration';
export const SETTINGS_RADAR_WIDGET_FADE = 'radar_widget_fade';
export const SETTINGS_RADAR_WIDGET_EXPANDED = 'radar_widget_expanded';
// stored hex colors: removed to use the default
export const SETTINGS_RADAR_WIDGET_BACKGROUND_COLOR = 'radar_widget_background_color';
export const SETTINGS_RADAR_WIDGET_GRID_COLOR = 'radar_widget_grid_color';
export const SETTINGS_RADAR_WIDGET_OPACITY = 'radar_widget_opacity';
export const SETTINGS_WEATHER_DATA_LAYOUT = 'weather_data_layout';
export const SETTINGS_DESIGN_STYLE = 'design_style';
export const SETTINGS_ACCENT_FONT_WEIGHT = 'accent_font_weight';
export const SETTINGS_SHOW_EMPTY_DATA = 'show_empty_data';
export const SETTINGS_SHOW_MINUTELY_PRECIP = 'show_minutely_precip';
export const SETTINGS_DATA_INTENSITY = 'data_intensity';
export const SETTINGS_MIN_UV_INDEX = 'min_uv_index';
export const SETTINGS_MAIN_CHART_NB_HOURS = 'main_chart_nb_hours';
export const SETTINGS_MAIN_CHART_VISIBLE_HOURS = 'main_chart_visible_hours';
export const SETTINGS_HOURLY_ODD_COLORS = 'hourly_odd_colors';
export const SETTINGS_PROVIDER = 'provider';
export const SETTINGS_PROVIDER_AQI = 'provider_aqi';
export const SETTINGS_PROVIDER_MARINE = 'provider_marine';
export const SETTINGS_WEATHER_LOCATION = 'weatherLocation';
export const SETTINGS_FAVORITES = 'favorites';
export const SETTINGS_DAILY_DATE_FORMAT = 'daily_date_format';
export const SETTINGS_DAILY_DATA_ALIGNMENT = 'daily_data_alignment';
export const SETTINGS_HOURLY_MAIN_DATA = 'hourly_main_data';

export const DEFAULT_COLOR_THEME = 'default';

export const MAIN_PAGE_HOURLY_CHART = false;
export const HOURLY_VIEW_MODE = 'classic';
export const SWIPE_ACTION_BAR_PROVIDER = false;

export const ANIMATIONS_ENABLED = false;
export const CHARTS_LANDSCAPE = false;
export const CHARTS_PORTRAIT_FULLSCREEN = false;
export const DECIMAL_METRICS_TEMP = false;
export const SHOW_CURRENT_DAY_DAILY = false;
export const RADAR_WIDGET_LAYOUTS = ['off', 'banner', 'collapsible'];
export const RADAR_WIDGET_LAYOUT = 'collapsible';
export const RADAR_WIDGET_SHOWS = ['always', 'forecast'];
export const RADAR_WIDGET_SHOW = 'always';
export const RADAR_WIDGET_AUTOLOOP = true;
export const RADAR_WIDGET_BACKGROUNDS = ['none', 'osm'];
export const RADAR_WIDGET_BACKGROUND = 'none';
export const RADAR_WIDGET_SMOOTH = true;
export const RADAR_WIDGET_SIZES = ['small', 'medium', 'large'];
export const RADAR_WIDGET_SIZE = 'medium';
// minutes: the radar has a frame every 10 minutes, 2 hours of past and 1 hour of nowcast
export const RADAR_WIDGET_PAST = 60;
export const RADAR_WIDGET_FUTURE = 60;
// milliseconds a frame stays on screen
export const RADAR_WIDGET_FRAME_DURATION = 500;
export const RADAR_WIDGET_FADE = false;
export const RADAR_WIDGET_EXPANDED = false;
export const RADAR_WIDGET_GRID_COLOR = '#4ea8de';
export const RADAR_WIDGET_OPACITY = 1;
export const SHOW_DAILY_IN_CURRENTLY = false;
export const FEELS_LIKE_TEMPERATURE = false;
export const ALWAYS_SHOW_PRECIP_PROB = false;
export const DEFAULT_METRIC_CM_TO_MM = true;
export const DEFAULT_DAILY_DATE_FORMAT = 'DD/MM';
export const DEFAULT_DAILY_DATA_ALIGNMENT = 'center';

export const WEATHER_DATA_LAYOUT = 'grid';
export const DESIGN_STYLE = 'modern';
export const ACCENT_FONT_WEIGHT = 700;
export const SHOW_EMPTY_DATA = false;
export const SHOW_MINUTELY_PRECIP = true;
export const DATA_INTENSITY = true;

export const MAX_NB_DAYS_FORECAST = 16;
export const NB_DAYS_FORECAST = 7;
export const NB_HOURS_FORECAST = 72;
export const MAIN_CHART_NB_HOURS = 72;
export const MAIN_CHART_VISIBLE_HOURS = 24;
export const NB_MINUTES_FORECAST = 60;
export const DEFAULT_HOURLY_ODD_COLORS = true;
export const DEFAULT_HOURLYMAIN_DATA = '["precipAccumulation", "windBearing", "iconId", "temperature"]';

export const MIN_UV_INDEX = 0;

export const PROVIDER_PADDING = 4;
