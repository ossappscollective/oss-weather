import { l } from '~/helpers/locale';

export interface CompassInfo {
    exact: string;
    rough: string;
    bearing: number;
}

export function getCompassInfo(bearing: number): CompassInfo {
    if (bearing < 0) {
        bearing += 360;
    }
    let result: { exact: string; rough: string };
    switch (Math.round(bearing / 22.5)) {
        case 1:
            result = {
                exact: l('NNE'),
                rough: l('N')
            };
            break;
        case 2:
            result = {
                exact: l('NE'),
                rough: l('N')
            };
            break;
        case 3:
            result = {
                exact: l('ENE'),
                rough: l('E')
            };
            break;
        case 4:
            result = {
                exact: l('E'),
                rough: l('E')
            };
            break;
        case 5:
            result = {
                exact: l('ESE'),
                rough: l('E')
            };
            break;
        case 6:
            result = {
                exact: l('SE'),
                rough: l('E')
            };
            break;
        case 7:
            result = {
                exact: l('SSE'),
                rough: l('S')
            };
            break;
        case 8:
            result = {
                exact: l('S'),
                rough: l('S')
            };
            break;
        case 9:
            result = {
                exact: l('SSW'),
                rough: l('S')
            };
            break;
        case 10:
            result = {
                exact: l('SW'),
                rough: l('S')
            };
            break;
        case 11:
            result = {
                exact: l('WSW'),
                rough: l('W')
            };
            break;
        case 12:
            result = {
                exact: l('W'),
                rough: l('W')
            };
            break;
        case 13:
            result = {
                exact: l('WNW'),
                rough: l('W')
            };
            break;
        case 14:
            result = {
                exact: l('NW'),
                rough: l('W')
            };
            break;
        case 15:
            result = {
                exact: l('NNW'),
                rough: l('N')
            };
            break;
        default:
            result = {
                exact: l('N'),
                rough: l('N')
            };
    }

    return { ...result, bearing };
}
