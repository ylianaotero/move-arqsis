/**
 * R8: soportar picos de carga GPS hasta 50× el perfil nominal.
 *
 * Perfil nominal (R2): 50 conductores × 1 POST /telemetry/gps cada 10 s ≈ 5 req/s.
 * Pico 50×: 250 req/s reutilizando los mismos 50 deviceIds del seed (`k6-gps-vu-*`).
 *
 * Verifica que telemetry sigue ingiriendo y que lecturas de bookings (grupo crítico R7)
 * mantienen SLA R2 bajo la carga extra.
 *
 * Requiere seed previo (mínimo flota GPS):
 *   TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry npm run seed:volume -- --bookings 5000 --gps-drivers 50 --clean
 *
 * Uso:
 *   npm run bench:r8:k6
 *   LOAD_MULTIPLIER=50 DURATION=1m npm run bench:r8:k6
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

const baseUrl = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const gpsBaseUrl = (
    __ENV.GPS_BASE_URL ||
    (baseUrl.includes(':8080') ? baseUrl : 'http://localhost:8080')
).replace(/\/$/, '');

const customerId = __ENV.CUSTOMER_ID || 'loadtest-customer-heavy';
const duration = __ENV.DURATION || '1m';

const BASE_DRIVERS = Number(__ENV.BASE_DRIVERS || 50);
const BASE_INTERVAL_SECONDS = Number(__ENV.BASE_INTERVAL_SECONDS || 10);
const LOAD_MULTIPLIER = Number(__ENV.LOAD_MULTIPLIER || 50);
const BOOKING_HEALTH_VUS = Number(__ENV.BOOKING_HEALTH_VUS || 10);

const nominalRatePerSecond = BASE_DRIVERS / BASE_INTERVAL_SECONDS;
const spikeRatePerSecond = nominalRatePerSecond * LOAD_MULTIPLIER;

export const options = {
    scenarios: {
        gps_spike: {
            executor: 'constant-arrival-rate',
            rate: spikeRatePerSecond,
            timeUnit: '1s',
            duration,
            preAllocatedVUs: Math.min(BASE_DRIVERS, 100),
            maxVUs: Math.max(BASE_DRIVERS, 200),
            exec: 'gpsIngest',
            tags: { scenario: 'gps_spike' },
        },
        booking_health: {
            executor: 'constant-vus',
            vus: BOOKING_HEALTH_VUS,
            duration,
            exec: 'listCustomerBookings',
            tags: { scenario: 'booking_health' },
        },
    },
    thresholds: {
        'http_req_duration{scenario:gps_spike}': [`p(95)<${__ENV.R8_GPS_P95_MS || 3000}`],
        'http_req_failed{scenario:gps_spike}': [`rate<${__ENV.R8_GPS_FAIL_RATE || 0.02}`],
        'http_req_duration{scenario:booking_health}': ['p(95)<500'],
        'http_req_failed{scenario:booking_health}': ['rate<0.01'],
    },
};

export function gpsIngest() {
    const driverIndex = (__ITER % BASE_DRIVERS) + 1;
    const deviceId = `k6-gps-vu-${driverIndex}`;
    const payload = JSON.stringify({
        deviceId,
        latitude: -34.9 + (driverIndex % 100) * 0.0001,
        longitude: -56.16 + (driverIndex % 100) * 0.0001,
        recordedAt: new Date().toISOString(),
    });

    const res = http.post(`${gpsBaseUrl}/telemetry/gps`, payload, {
        headers: { 'Content-Type': 'application/json' },
        tags: { scenario: 'gps_spike' },
        responseCallback: http.expectedStatuses(201, 403),
    });

    check(res, {
        'GPS ingest 201 or 403': (r) => r.status === 201 || r.status === 403,
        'GPS ingest 201 (registered device)': (r) => r.status === 201,
    });
}

export function listCustomerBookings() {
    const res = http.get(
        `${baseUrl}/bookings?customerId=${customerId}&page=1&pageSize=50`,
        { tags: { scenario: 'booking_health' } }
    );
    check(res, { 'customer bookings list 200': (r) => r.status === 200 });
    sleep(0.3);
}

function line(data, scenario, label) {
    const tagged = data.metrics[`http_req_duration{scenario:${scenario}}`];
    const values = tagged?.values;
    if (!values) {
        return `${label}: (sin datos)`;
    }
    const p50 = values['p(50)'] ?? values.med;
    const p95 = values['p(95)'];
    const p99 = values['p(99)'];
    return `${label}: p50=${p50?.toFixed?.(1) ?? '?'}ms p95=${p95?.toFixed?.(1) ?? '?'}ms p99=${p99?.toFixed?.(1) ?? '?'}ms`;
}

export function handleSummary(data) {
    const gpsFailed = data.metrics['http_req_failed{scenario:gps_spike}']?.values?.rate;
    const bookingFailed = data.metrics['http_req_failed{scenario:booking_health}']?.values?.rate;

    return {
        stdout: [
            '',
            '=== R8 pico GPS (50× perfil nominal) ===',
            `Nominal: ${BASE_DRIVERS} conductores / ${BASE_INTERVAL_SECONDS}s ≈ ${nominalRatePerSecond.toFixed(1)} req/s`,
            `Pico: ×${LOAD_MULTIPLIER} → ${spikeRatePerSecond.toFixed(1)} req/s durante ${duration}`,
            `GPS_BASE_URL=${gpsBaseUrl} | BASE_URL=${baseUrl}`,
            line(data, 'gps_spike', 'Ingesta GPS (pico)') +
                `  [objetivo p95 < ${__ENV.R8_GPS_P95_MS || 3000}ms, fail < ${Number(__ENV.R8_GPS_FAIL_RATE || 0.02) * 100}%]`,
            line(data, 'booking_health', 'Listado cliente (salud R7)') + '  [objetivo p95 < 500ms]',
            `GPS fail rate: ${gpsFailed != null ? (gpsFailed * 100).toFixed(2) : '?'}%`,
            `Bookings fail rate: ${bookingFailed != null ? (bookingFailed * 100).toFixed(2) : '?'}%`,
            '',
        ].join('\n'),
    };
}
