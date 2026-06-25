/**
 * Shared benchmark identifiers — keep in sync with deployment/scripts/seed.mjs
 */
export const PREFIX = 'loadtest';

export const TOP_FREQUENT_COUNT = 20;

export function topCustomerId(index) {
    return `${PREFIX}-top-${String(index).padStart(2, '0')}`;
}

export function topGoodId(customerIndex, suffix = 'a') {
    return `${PREFIX}-good-top-${String(customerIndex).padStart(2, '0')}-${suffix}`;
}

export const INFREQUENT_COMPANY_ID = `${PREFIX}-company-infrequent`;
export const INFREQUENT_GOOD_ID = `${PREFIX}-good-infrequent-a`;

export const LIST_CUSTOMER_ID = topCustomerId(1);
export const SAMPLE_BOOKING_ID = `${PREFIX}-booking-00000000`;

export function k6GpsDeviceId(vu) {
    return `k6-gps-vu-${vu}`;
}

export function transferIdForVu(vu) {
    return `${PREFIX}-transfer-${String(vu - 1).padStart(8, '0')}`;
}

export const BENCH_RED_ZONE_ID = `${PREFIX}-bench-red-zone`;
export const BENCH_INSIDE_LAT = -34.905;
export const BENCH_INSIDE_LNG = -56.165;
export const BENCH_OUTSIDE_LAT = -34.88;
export const BENCH_OUTSIDE_LNG = -56.1;

export const GEO = {
    centro: {
        label: 'Centro',
        latitude: -34.9058944,
        longitude: -56.1913092,
    },
    pocitos: {
        label: 'Pocitos',
        latitude: -34.923056,
        longitude: -56.159444,
    },
    aeropuerto: {
        label: 'Aeropuerto',
        latitude: -34.838,
        longitude: -56.0308,
    },
};
