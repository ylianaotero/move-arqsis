/**
 * R2:
 * - Listados p95 < 500 ms, consultas p95 < 300 ms
 * - Carga máxima de fondo: 100 reservas/min + 50 conductores en simultáneo
 *
 * Conductores: POST /telemetry/gps cada 10 s (vía gateway por defecto).
 * Sin vehículo/traslado activo por VU → 403. Tras `npm run seed:volume` (default --gps-drivers 50) → 201.
 *
 * Uso (con seed previo: npm run seed:volume — incluye flota k6-gps-vu-* + proyección telemetry):
 *   k6 run deployment/k6/r2-letter.js
 *   BASE_URL=http://localhost:8080 k6 run deployment/k6/r2-letter.js
 *   GPS_BASE_URL=http://localhost:8080 BASE_URL=http://localhost:3000 k6 run deployment/k6/r2-letter.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

const baseUrl = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const gpsBaseUrl = (
    __ENV.GPS_BASE_URL ||
    (baseUrl.includes(':8080') ? baseUrl : 'http://localhost:8080')
).replace(/\/$/, '');
const customerId = __ENV.CUSTOMER_ID || 'loadtest-customer-heavy';
const bookingId = __ENV.BOOKING_ID || 'loadtest-booking-00000000';
const duration = __ENV.DURATION || '2m';

const BOOKINGS_PER_MINUTE = Number(__ENV.BOOKINGS_PER_MINUTE || 100);
const DRIVER_GPS_VUS = Number(__ENV.DRIVER_GPS_VUS || 50);
const GPS_INTERVAL_SECONDS = Number(__ENV.GPS_INTERVAL_SECONDS || 10);
const CUSTOMER_LIST_VUS = Number(__ENV.CUSTOMER_LIST_VUS || 25);
const OPERATOR_QUEUE_VUS = Number(__ENV.OPERATOR_QUEUE_VUS || 5);
const BOOKING_DETAIL_VUS = Number(__ENV.BOOKING_DETAIL_VUS || 15);

function futureIsoDate() {
    return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
}

export const options = {
    scenarios: {
        write_bookings: {
            executor: 'constant-arrival-rate',
            rate: BOOKINGS_PER_MINUTE,
            timeUnit: '1m',
            duration,
            preAllocatedVUs: 10,
            maxVUs: 30,
            exec: 'createBooking',
            tags: { scenario: 'write_bookings' },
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
    },
    thresholds: {
        'http_req_duration{scenario:customer_bookings_list}': ['p(95)<500'],
        'http_req_duration{scenario:operator_classification_queue}': ['p(95)<500'],
        'http_req_duration{scenario:booking_detail}': ['p(95)<300'],
        'http_req_failed{scenario:customer_bookings_list}': ['rate<0.01'],
        'http_req_failed{scenario:operator_classification_queue}': ['rate<0.01'],
        'http_req_failed{scenario:booking_detail}': ['rate<0.01'],
    },
};

export function createBooking() {
    const payload = JSON.stringify({
        customerId: `k6-writer-${__VU}`,
        origin: 'Centro',
        destination: 'Pocitos',
        date: futureIsoDate(),
        goods: [{ description: 'dos monitores' }],
    });
    const res = http.post(`${baseUrl}/bookings`, payload, {
        headers: { 'Content-Type': 'application/json' },
        tags: { scenario: 'write_bookings' },
    });
    check(res, { 'POST booking 201': (r) => r.status === 201 });
}

export function driverGps() {
    const deviceId = `k6-gps-vu-${__VU}`;
    const payload = JSON.stringify({
        deviceId,
        latitude: -34.9 + (__VU % 100) * 0.0001,
        longitude: -56.16 + (__VU % 100) * 0.0001,
        recordedAt: new Date().toISOString(),
    });
    const res = http.post(`${gpsBaseUrl}/telemetry/gps`, payload, {
        headers: { 'Content-Type': 'application/json' },
        tags: { scenario: 'driver_gps' },
        responseCallback: http.expectedStatuses(201, 403),
    });
    check(res, {
        'GPS ingest 201 or 403': (r) => r.status === 201 || r.status === 403,
    });
    sleep(GPS_INTERVAL_SECONDS);
}

export function listCustomerBookings() {
    const res = http.get(
        `${baseUrl}/bookings?customerId=${customerId}&page=1&pageSize=50`,
        { tags: { scenario: 'customer_bookings_list' } }
    );
    check(res, { 'customer bookings list 200': (r) => r.status === 200 });
    sleep(0.3);
}

export function listOperatorClassificationQueue() {
    const res = http.get(
        `${baseUrl}/bookings?status=REQUIRES_MANUAL_CLASSIFICATION&page=1&pageSize=50`,
        { tags: { scenario: 'operator_classification_queue' } }
    );
    check(res, { 'operator classification queue 200': (r) => r.status === 200 });
    sleep(0.5);
}

export function getBookingDetail() {
    const res = http.get(`${baseUrl}/bookings/${bookingId}`, {
        tags: { scenario: 'booking_detail' },
    });
    check(res, { 'booking detail 200': (r) => r.status === 200 });
    sleep(0.2);
}

export function handleSummary(data) {
    const line = (name, label) => {
        const tagged = data.metrics[`http_req_duration{scenario:${name}}`];
        const fallback = data.metrics.http_req_duration?.values;
        const values = tagged?.values ?? fallback;
        if (!values) return `${label}: (sin datos)`;
        const p50 = values['p(50)'] ?? values.med;
        const p95 = values['p(95)'];
        const p99 = values['p(99)'];
        return `${label}: p50=${p50?.toFixed?.(1) ?? '?'}ms p95=${p95?.toFixed?.(1) ?? '?'}ms p99=${p99?.toFixed?.(1) ?? '?'}ms`;
    };
    return {
        stdout: [
            '',
            '=== R2 carga máxima (letra) ===',
            `Escritura: ${BOOKINGS_PER_MINUTE} reservas/min | Conductores GPS: ${DRIVER_GPS_VUS} VUs (POST /telemetry/gps cada ${GPS_INTERVAL_SECONDS}s) | Duración: ${duration}`,
            line('customer_bookings_list', 'Listado cliente (customerId)') + '  [objetivo p95 < 500ms]',
            line('operator_classification_queue', 'Cola clasificación operador') + '  [objetivo p95 < 500ms]',
            line('booking_detail', 'Detalle reserva por id') + '  [objetivo p95 < 300ms]',
            line('driver_gps', 'Ingesta GPS (carga de fondo F14)') + '  [sin umbral R2; ver bench:r3:k6 / bench:r8:k6]',
            '',
        ].join('\n'),
    };
}
