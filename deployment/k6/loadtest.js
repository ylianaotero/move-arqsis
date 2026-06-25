/**
 * MOVE unified load test (k6).
 *
 * Prerequisites:
 *   npm run seed
 *
 * Profiles (PROFILE env):
 *   all  — R2 reads + R1 company writes + background GPS + individual writes (default)
 *   r2   — R2 only (reads + background load)
 *   r1   — R1 company booking latency only
 *   r3   — alert e2e latency (F15/F16)
 *   r8   — GPS spike 50× + booking health reads
 *
 * Examples:
 *   MOVE_AUTH_PASSWORD='...' npm run seed && npm run bench:k6
 *   MOVE_AUTH_PASSWORD='...' npm run bench:k6:r2
 *   PROFILE=r1 npm run bench:k6:r1
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

import {
    baseUrl,
    gpsBaseUrl,
    duration,
    profileIncludes,
    BOOKINGS_PER_MINUTE,
    DRIVER_GPS_VUS,
    GPS_INTERVAL_SECONDS,
    CUSTOMER_LIST_VUS,
    OPERATOR_QUEUE_VUS,
    BOOKING_DETAIL_VUS,
    FREQUENT_COMPANY_RATE,
    INFREQUENT_COMPANY_RATE,
    BASE_DRIVERS,
    BASE_INTERVAL_SECONDS,
    LOAD_MULTIPLIER,
    BOOKING_HEALTH_VUS,
    R3_VUS,
    R3_ITERATIONS,
    LIST_CUSTOMER_ID,
    SAMPLE_BOOKING_ID,
    TOP_FREQUENT_COUNT,
    topCustomerId,
    topGoodId,
    INFREQUENT_COMPANY_ID,
    INFREQUENT_GOOD_ID,
    k6GpsDeviceId,
    transferIdForVu,
    BENCH_INSIDE_LAT,
    BENCH_INSIDE_LNG,
    BENCH_OUTSIDE_LAT,
    BENCH_OUTSIDE_LNG,
    companyBookingPayload,
    individualBookingPayload,
} from './lib/env.js';
import { bearerAuthHeaders, loginAccessToken } from './lib/auth.js';
import { buildSummaryRows, buildThresholdTable } from './lib/summary.js';

const alertE2eMs = new Trend('alert_e2e_ms', true);

/** JWT tokens for gateway-protected routes (shared across VUs). */
export function setup() {
    return {
        operatorToken: loginAccessToken(baseUrl, 'operator@move.com'),
        individualToken: loginAccessToken(baseUrl, 'individual@move.com'),
        companyToken: loginAccessToken(baseUrl, 'company@move.com'),
    };
}

const nominalGpsRate = BASE_DRIVERS / BASE_INTERVAL_SECONDS;
const spikeGpsRate = nominalGpsRate * LOAD_MULTIPLIER;

function buildScenarios() {
    const scenarios = {};

    if (profileIncludes('r2') || profileIncludes('all')) {
        Object.assign(scenarios, {
            write_individual_bookings: {
                executor: 'constant-arrival-rate',
                rate: BOOKINGS_PER_MINUTE,
                timeUnit: '1m',
                duration,
                preAllocatedVUs: 10,
                maxVUs: 30,
                exec: 'createIndividualBooking',
                tags: { scenario: 'write_individual_bookings' },
            },
            driver_gps: {
                executor: 'constant-vus',
                vus: DRIVER_GPS_VUS,
                duration,
                exec: 'driverGps',
                tags: { scenario: 'driver_gps' },
            },
            customer_bookings_list: {
                executor: 'constant-vus',
                vus: CUSTOMER_LIST_VUS,
                duration,
                exec: 'listCustomerBookings',
                tags: { scenario: 'customer_bookings_list' },
            },
            operator_classification_queue: {
                executor: 'constant-vus',
                vus: OPERATOR_QUEUE_VUS,
                duration,
                exec: 'listOperatorClassificationQueue',
                tags: { scenario: 'operator_classification_queue' },
            },
            booking_detail: {
                executor: 'constant-vus',
                vus: BOOKING_DETAIL_VUS,
                duration,
                exec: 'getBookingDetail',
                tags: { scenario: 'booking_detail' },
            },
        });
    }

    if (profileIncludes('r1') || profileIncludes('all')) {
        Object.assign(scenarios, {
            frequent_company_booking: {
                executor: 'constant-arrival-rate',
                rate: FREQUENT_COMPANY_RATE,
                timeUnit: '1m',
                duration,
                preAllocatedVUs: 5,
                maxVUs: 20,
                exec: 'createFrequentCompanyBooking',
                tags: { scenario: 'frequent_company_booking' },
            },
            infrequent_company_booking: {
                executor: 'constant-arrival-rate',
                rate: INFREQUENT_COMPANY_RATE,
                timeUnit: '1m',
                duration,
                preAllocatedVUs: 5,
                maxVUs: 20,
                exec: 'createInfrequentCompanyBooking',
                tags: { scenario: 'infrequent_company_booking' },
            },
        });
    }

    if (profileIncludes('r3')) {
        scenarios.alert_latency = {
            executor: 'per-vu-iterations',
            vus: R3_VUS,
            iterations: R3_ITERATIONS,
            maxDuration: '3m',
            exec: 'measureAlertLatency',
            tags: { scenario: 'alert_latency' },
        };
    }

    if (profileIncludes('r8')) {
        Object.assign(scenarios, {
            gps_spike: {
                executor: 'constant-arrival-rate',
                rate: spikeGpsRate,
                timeUnit: '1s',
                duration,
                preAllocatedVUs: Math.min(BASE_DRIVERS, 100),
                maxVUs: Math.max(BASE_DRIVERS, 200),
                exec: 'gpsSpikeIngest',
                tags: { scenario: 'gps_spike' },
            },
            booking_health: {
                executor: 'constant-vus',
                vus: BOOKING_HEALTH_VUS,
                duration,
                exec: 'listCustomerBookings',
                tags: { scenario: 'booking_health' },
            },
        });
    }

    return scenarios;
}

function buildThresholds() {
    const thresholds = {};

    if (profileIncludes('r2') || profileIncludes('all')) {
        Object.assign(thresholds, {
            'http_req_duration{scenario:customer_bookings_list}': ['p(95)<500'],
            'http_req_duration{scenario:operator_classification_queue}': ['p(95)<500'],
            'http_req_duration{scenario:booking_detail}': ['p(95)<300'],
            'http_req_failed{scenario:customer_bookings_list}': ['rate<0.01'],
            'http_req_failed{scenario:operator_classification_queue}': ['rate<0.01'],
            'http_req_failed{scenario:booking_detail}': ['rate<0.01'],
        });
    }

    if (profileIncludes('r1') || profileIncludes('all')) {
        Object.assign(thresholds, {
            'http_req_duration{scenario:frequent_company_booking}': ['p(95)<600'],
            'http_req_duration{scenario:infrequent_company_booking}': ['p(95)<1000'],
            'http_req_failed{scenario:frequent_company_booking}': ['rate<0.01'],
            'http_req_failed{scenario:infrequent_company_booking}': ['rate<0.01'],
        });
    }

    if (profileIncludes('r3')) {
        Object.assign(thresholds, {
            alert_e2e_ms: ['p(95)<5000'],
            'http_req_failed{scenario:alert_latency}': ['rate<0.01'],
            checks: ['rate>0.99'],
        });
    }

    if (profileIncludes('r8')) {
        Object.assign(thresholds, {
            'http_req_duration{scenario:gps_spike}': [`p(95)<${__ENV.R8_GPS_P95_MS || 3000}`],
            'http_req_failed{scenario:gps_spike}': [`rate<${__ENV.R8_GPS_FAIL_RATE || 0.02}`],
            'http_req_duration{scenario:booking_health}': ['p(95)<500'],
            'http_req_failed{scenario:booking_health}': ['rate<0.01'],
        });
    }

    return thresholds;
}

export const options = {
    scenarios: buildScenarios(),
    thresholds: buildThresholds(),
};

export function createIndividualBooking(auth) {
    const res = http.post(`${baseUrl}/bookings`, individualBookingPayload(), {
        headers: {
            ...bearerAuthHeaders(auth.individualToken),
            'Content-Type': 'application/json',
        },
        tags: { scenario: 'write_individual_bookings' },
        timeout: '120s',
    });
    check(res, { 'individual booking 201': (r) => r.status === 201 });
}

export function createFrequentCompanyBooking(auth) {
    const index = (__ITER % TOP_FREQUENT_COUNT) + 1;
    const customerId = topCustomerId(index);
    const res = http.post(
        `${baseUrl}/bookings`,
        companyBookingPayload(customerId, topGoodId(index, 'a')),
        {
            headers: {
                ...bearerAuthHeaders(auth.companyToken),
                'Content-Type': 'application/json',
            },
            tags: { scenario: 'frequent_company_booking' },
        }
    );
    check(res, { 'frequent company booking 201': (r) => r.status === 201 });
}

export function createInfrequentCompanyBooking(auth) {
    const res = http.post(
        `${baseUrl}/bookings`,
        companyBookingPayload(INFREQUENT_COMPANY_ID, INFREQUENT_GOOD_ID),
        {
            headers: {
                ...bearerAuthHeaders(auth.companyToken),
                'Content-Type': 'application/json',
            },
            tags: { scenario: 'infrequent_company_booking' },
        }
    );
    check(res, { 'infrequent company booking 201': (r) => r.status === 201 });
}

export function driverGps() {
    const deviceId = k6GpsDeviceId(__VU);
    const res = http.post(
        `${gpsBaseUrl}/telemetry/gps`,
        JSON.stringify({
            deviceId,
            latitude: -34.9 + (__VU % 100) * 0.0001,
            longitude: -56.16 + (__VU % 100) * 0.0001,
            recordedAt: new Date().toISOString(),
        }),
        {
            headers: { 'Content-Type': 'application/json' },
            tags: { scenario: 'driver_gps' },
            responseCallback: http.expectedStatuses(201, 403),
        }
    );
    check(res, {
        'GPS ingest 201 or 403': (r) => r.status === 201 || r.status === 403,
    });
    sleep(GPS_INTERVAL_SECONDS);
}

export function gpsSpikeIngest() {
    const driverIndex = (__ITER % BASE_DRIVERS) + 1;
    const deviceId = k6GpsDeviceId(driverIndex);
    const res = http.post(
        `${gpsBaseUrl}/telemetry/gps`,
        JSON.stringify({
            deviceId,
            latitude: -34.9 + (driverIndex % 100) * 0.0001,
            longitude: -56.16 + (driverIndex % 100) * 0.0001,
            recordedAt: new Date().toISOString(),
        }),
        {
            headers: { 'Content-Type': 'application/json' },
            tags: { scenario: 'gps_spike' },
            responseCallback: http.expectedStatuses(201, 403),
        }
    );
    check(res, {
        'GPS spike 201 or 403': (r) => r.status === 201 || r.status === 403,
        'GPS spike 201': (r) => r.status === 201,
    });
}

export function listCustomerBookings(auth) {
    const scenario =
        profileIncludes('r8') && !profileIncludes('all') && !profileIncludes('r2')
            ? 'booking_health'
            : 'customer_bookings_list';
    const res = http.get(
        `${baseUrl}/bookings?customerId=${LIST_CUSTOMER_ID}&page=1&pageSize=50`,
        {
            headers: bearerAuthHeaders(auth.operatorToken),
            tags: { scenario },
        }
    );
    check(res, { 'customer bookings list 200': (r) => r.status === 200 });
    sleep(0.3);
}

export function listOperatorClassificationQueue(auth) {
    const res = http.get(
        `${baseUrl}/bookings?status=REQUIRES_MANUAL_CLASSIFICATION&page=1&pageSize=50`,
        {
            headers: bearerAuthHeaders(auth.operatorToken),
            tags: { scenario: 'operator_classification_queue' },
        }
    );
    check(res, { 'operator classification queue 200': (r) => r.status === 200 });
    sleep(0.5);
}

export function getBookingDetail(auth) {
    const res = http.get(`${baseUrl}/bookings/${SAMPLE_BOOKING_ID}`, {
        headers: bearerAuthHeaders(auth.operatorToken),
        tags: { scenario: 'booking_detail' },
    });
    check(res, { 'booking detail 200': (r) => r.status === 200 });
    sleep(0.2);
}

function postGps(deviceId, latitude, longitude) {
    return http.post(
        `${gpsBaseUrl}/telemetry/gps`,
        JSON.stringify({
            deviceId,
            latitude,
            longitude,
            recordedAt: new Date().toISOString(),
        }),
        {
            headers: { 'Content-Type': 'application/json' },
            tags: { scenario: 'alert_latency' },
            responseCallback: http.expectedStatuses(201, 403),
        }
    );
}

export function measureAlertLatency() {
    const deviceId = k6GpsDeviceId(__VU);
    const transferId = transferIdForVu(__VU);

    const resolveRes = postGps(deviceId, BENCH_OUTSIDE_LAT, BENCH_OUTSIDE_LNG);
    check(resolveRes, { 'resolve GPS 201': (r) => r.status === 201 });
    sleep(0.05);

    const started = Date.now();
    const gpsRes = postGps(deviceId, BENCH_INSIDE_LAT, BENCH_INSIDE_LNG);
    const gpsOk = check(gpsRes, { 'trigger GPS 201': (r) => r.status === 201 });

    const alertsRes = http.get(
        `${gpsBaseUrl}/telemetry/alerts?transferId=${transferId}&status=active`,
        { tags: { scenario: 'alert_latency' } }
    );

    alertE2eMs.add(Date.now() - started);

    check(alertsRes, {
        'alerts query 200': (r) => r.status === 200,
        'red_zone_entry active': (r) => {
            if (!gpsOk) return false;
            const body = r.json();
            return (
                Array.isArray(body.alerts) &&
                body.alerts.some(
                    (alert) => alert.type === 'red_zone_entry' && alert.status === 'active'
                )
            );
        },
    });
    sleep(0.2);
}

export function handleSummary(data) {
    const profile = __ENV.PROFILE || 'all';
    const header = [
        '',
        '=== MOVE load test ===',
        `PROFILE=${profile} | duration=${duration}`,
    ].join('\n');
    const table = buildThresholdTable(buildSummaryRows(profileIncludes, __ENV), data);
    return { stdout: `${header}\n${table}` };
}
