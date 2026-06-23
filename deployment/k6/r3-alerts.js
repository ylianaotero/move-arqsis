/**
 * R3: alertas visibles en < 5s tras ingesta GPS.
 * Mide el tiempo desde POST /telemetry/gps (dentro de zona roja) hasta GET /telemetry/alerts
 * con una alerta activa `red_zone_entry` para el mismo traslado.
 *
 * Requiere seed con flota GPS + zona roja de benchmark:
 *   TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry npm run seed:volume -- --bookings 100 --gps-drivers 20 --clean
 *
 * Uso (stack levantado):
 *   npm run bench:r3:k6
 *   GPS_BASE_URL=http://localhost:8080 k6 run deployment/k6/r3-alerts.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const gpsBaseUrl = (
    __ENV.GPS_BASE_URL ||
    (__ENV.BASE_URL?.includes(':8080') ? __ENV.BASE_URL : 'http://localhost:8080')
).replace(/\/$/, '');

const PREFIX = __ENV.SEED_PREFIX || 'loadtest';
const VUS = Number(__ENV.R3_VUS || 10);
const ITERATIONS = Number(__ENV.R3_ITERATIONS || 5);

/** Punto dentro de `loadtest-bench-red-zone` (seed-volume). */
const INSIDE_LAT = Number(__ENV.BENCH_INSIDE_LAT || -34.905);
const INSIDE_LNG = Number(__ENV.BENCH_INSIDE_LNG || -56.165);
/** Punto fuera de la zona (auto-resolve de alertas previas). */
const OUTSIDE_LAT = Number(__ENV.BENCH_OUTSIDE_LAT || -34.88);
const OUTSIDE_LNG = Number(__ENV.BENCH_OUTSIDE_LNG || -56.1);

const alertE2eMs = new Trend('alert_e2e_ms', true);

export const options = {
    scenarios: {
        alert_latency: {
            executor: 'per-vu-iterations',
            vus: VUS,
            iterations: ITERATIONS,
            maxDuration: '3m',
            exec: 'measureAlertLatency',
            tags: { scenario: 'alert_latency' },
        },
    },
    thresholds: {
        alert_e2e_ms: ['p(95)<5000'],
        'http_req_failed{scenario:alert_latency}': ['rate<0.01'],
        checks: ['rate>0.99'],
    },
};

function transferIdForVu(vu) {
    return `${PREFIX}-transfer-${String(vu - 1).padStart(8, '0')}`;
}

function deviceIdForVu(vu) {
    return `k6-gps-vu-${vu}`;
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
    const vu = __VU;
    const deviceId = deviceIdForVu(vu);
    const transferId = transferIdForVu(vu);

    const resolveRes = postGps(deviceId, OUTSIDE_LAT, OUTSIDE_LNG);
    check(resolveRes, {
        'resolve GPS 201': (r) => r.status === 201,
    });
    sleep(0.05);

    const started = Date.now();
    const gpsRes = postGps(deviceId, INSIDE_LAT, INSIDE_LNG);
    const gpsOk = check(gpsRes, {
        'trigger GPS 201': (r) => r.status === 201,
    });

    const alertsRes = http.get(
        `${gpsBaseUrl}/telemetry/alerts?transferId=${transferId}&status=active`,
        { tags: { scenario: 'alert_latency' } }
    );

    alertE2eMs.add(Date.now() - started);

    check(alertsRes, {
        'alerts query 200': (r) => r.status === 200,
        'red_zone_entry active': (r) => {
            if (!gpsOk) {
                return false;
            }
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
    const values = data.metrics.alert_e2e_ms?.values;
    const p50 = values?.['p(50)'] ?? values?.med;
    const p95 = values?.['p(95)'];
    const p99 = values?.['p(99)'];
    const checksRate = data.metrics.checks?.values?.rate;

    return {
        stdout: [
            '',
            '=== R3 alertas (F15/F16) ===',
            `VUs=${VUS} iteraciones=${ITERATIONS} | GPS_BASE_URL=${gpsBaseUrl}`,
            `alert_e2e_ms (POST GPS en zona roja → GET alerta activa):`,
            `  p50=${p50?.toFixed?.(1) ?? '?'}ms  p95=${p95?.toFixed?.(1) ?? '?'}ms  p99=${p99?.toFixed?.(1) ?? '?'}ms  [objetivo p95 < 5000ms]`,
            `checks pass rate: ${checksRate != null ? (checksRate * 100).toFixed(1) : '?'}%`,
            '',
        ].join('\n'),
    };
}
