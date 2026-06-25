import { authHeaders as buildAuthHeaders } from './auth.js';
import {
    PREFIX,
    TOP_FREQUENT_COUNT,
    topCustomerId,
    topGoodId,
    INFREQUENT_COMPANY_ID,
    INFREQUENT_GOOD_ID,
    LIST_CUSTOMER_ID,
    SAMPLE_BOOKING_ID,
    k6GpsDeviceId,
    transferIdForVu,
    BENCH_INSIDE_LAT,
    BENCH_INSIDE_LNG,
    BENCH_OUTSIDE_LAT,
    BENCH_OUTSIDE_LNG,
    GEO,
} from './config.js';

export {
    PREFIX,
    TOP_FREQUENT_COUNT,
    topCustomerId,
    topGoodId,
    INFREQUENT_COMPANY_ID,
    INFREQUENT_GOOD_ID,
    LIST_CUSTOMER_ID,
    SAMPLE_BOOKING_ID,
    k6GpsDeviceId,
    transferIdForVu,
    BENCH_INSIDE_LAT,
    BENCH_INSIDE_LNG,
    BENCH_OUTSIDE_LAT,
    BENCH_OUTSIDE_LNG,
    GEO,
};

export const baseUrl = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
export const gpsBaseUrl = (
    __ENV.GPS_BASE_URL ||
    (baseUrl.includes(':8080') ? baseUrl : 'http://localhost:8080')
).replace(/\/$/, '');

export const duration = __ENV.DURATION || '2m';
export const profile = (__ENV.PROFILE || 'all').toLowerCase();

export const BOOKINGS_PER_MINUTE = Number(__ENV.BOOKINGS_PER_MINUTE || 100);
export const DRIVER_GPS_VUS = Number(__ENV.DRIVER_GPS_VUS || 50);
export const GPS_INTERVAL_SECONDS = Number(__ENV.GPS_INTERVAL_SECONDS || 10);
export const CUSTOMER_LIST_VUS = Number(__ENV.CUSTOMER_LIST_VUS || 25);
export const OPERATOR_QUEUE_VUS = Number(__ENV.OPERATOR_QUEUE_VUS || 5);
export const BOOKING_DETAIL_VUS = Number(__ENV.BOOKING_DETAIL_VUS || 15);
export const FREQUENT_COMPANY_RATE = Number(__ENV.FREQUENT_COMPANY_RATE || 50);
export const INFREQUENT_COMPANY_RATE = Number(__ENV.INFREQUENT_COMPANY_RATE || 50);

export const BASE_DRIVERS = Number(__ENV.BASE_DRIVERS || 50);
export const BASE_INTERVAL_SECONDS = Number(__ENV.BASE_INTERVAL_SECONDS || 10);
export const LOAD_MULTIPLIER = Number(__ENV.LOAD_MULTIPLIER || 50);
export const BOOKING_HEALTH_VUS = Number(__ENV.BOOKING_HEALTH_VUS || 10);
export const R3_VUS = Number(__ENV.R3_VUS || 10);
export const R3_ITERATIONS = Number(__ENV.R3_ITERATIONS || 5);

export function profileIncludes(section) {
    if (profile === 'all') {
        return section === 'r2' || section === 'r1';
    }
    return profile === section;
}

export function futureIsoDate() {
    return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
}

export function jsonAuthHeaders(role, userId = `${PREFIX}-operator`) {
    return buildAuthHeaders(role, userId);
}

export function companyBookingPayload(customerId, goodId) {
    return JSON.stringify({
        customerId,
        origin: GEO.centro,
        destination: GEO.pocitos,
        date: futureIsoDate(),
        goods: [goodId],
    });
}

export function individualBookingPayload(customerId) {
    return JSON.stringify({
        customerId,
        origin: GEO.centro,
        destination: GEO.pocitos,
        date: futureIsoDate(),
        goods: [{ description: 'dos monitores de 27 pulgadas' }],
    });
}
