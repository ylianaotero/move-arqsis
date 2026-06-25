/**
 * Builds a console-friendly threshold summary table for k6 handleSummary.
 */

function metricValues(data, scenario) {
    const key = scenario ? `http_req_duration{scenario:${scenario}}` : null;
    const metric = key ? data.metrics[key] : null;
    return metric?.values ?? null;
}

function thresholdResult(data, scenario, expression) {
    const key = `http_req_duration{scenario:${scenario}}`;
    const metric = data.metrics[key];
    if (!metric?.thresholds) return null;
    return metric.thresholds[expression]?.ok ?? null;
}

function formatMs(value) {
    if (value == null || Number.isNaN(value)) return '—';
    return `${value.toFixed(1)}ms`;
}

function passLabel(ok) {
    if (ok === true) return 'PASS';
    if (ok === false) return 'FAIL';
    return '—';
}

function pad(str, width) {
    const text = String(str);
    return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

/**
 * @param {import('k6/options').Options['thresholds']} thresholds
 * @param {Record<string, { values?: Record<string, number>; thresholds?: Record<string, { ok: boolean }> }>} metrics
 */
export function buildThresholdTable(rows, data) {
    const header = [
        pad('Scenario', 34),
        pad('p50', 10),
        pad('p95', 10),
        pad('Target', 14),
        'Result',
    ].join(' | ');

    const separator = '-'.repeat(header.length);
    const lines = ['', '=== MOVE threshold summary ===', '', header, separator];

    for (const row of rows) {
        let p50;
        let p95;
        let passed;

        if (row.customMetric) {
            const values = data.metrics[row.customMetric]?.values;
            p50 = values?.['p(50)'] ?? values?.med;
            p95 = values?.['p(95)'];
            const thresholdKey = row.thresholdExpr;
            passed =
                thresholdKey && data.metrics[row.customMetric]?.thresholds
                    ? data.metrics[row.customMetric].thresholds[thresholdKey]?.ok ?? null
                    : null;
        } else {
            const values = metricValues(data, row.scenario);
            p50 = values?.['p(50)'] ?? values?.med;
            p95 = values?.['p(95)'];
            passed = row.thresholdExpr
                ? thresholdResult(data, row.scenario, row.thresholdExpr)
                : null;
        }

        lines.push(
            [
                pad(row.label, 34),
                pad(formatMs(p50), 10),
                pad(formatMs(p95), 10),
                pad(row.target ?? '', 14),
                passLabel(passed),
            ].join(' | ')
        );
    }

    lines.push('');
    return lines.join('\n');
}

export function buildSummaryRows(profileIncludes, env = {}) {
    const rows = [];

    if (profileIncludes('r2') || profileIncludes('all')) {
        rows.push(
            {
                label: 'R2 list by customer',
                scenario: 'customer_bookings_list',
                target: 'p95 < 500ms',
                thresholdExpr: 'p(95)<500',
            },
            {
                label: 'R2 operator queue',
                scenario: 'operator_classification_queue',
                target: 'p95 < 500ms',
                thresholdExpr: 'p(95)<500',
            },
            {
                label: 'R2 booking detail',
                scenario: 'booking_detail',
                target: 'p95 < 300ms',
                thresholdExpr: 'p(95)<300',
            }
        );
    }

    if (profileIncludes('r1') || profileIncludes('all')) {
        rows.push(
            {
                label: 'R1 frequent company (F4.2)',
                scenario: 'frequent_company_booking',
                target: 'p95 < 600ms',
                thresholdExpr: 'p(95)<600',
            },
            {
                label: 'R1 infrequent company (F4.2)',
                scenario: 'infrequent_company_booking',
                target: 'p95 < 1000ms',
                thresholdExpr: 'p(95)<1000',
            }
        );
    }

    if (profileIncludes('r3')) {
        rows.push({
            label: 'R3 alert e2e',
            customMetric: 'alert_e2e_ms',
            target: 'p95 < 5000ms',
            thresholdExpr: 'p(95)<5000',
        });
    }

    if (profileIncludes('r8')) {
        const gpsTarget = env.R8_GPS_P95_MS || '3000';
        rows.push(
            {
                label: 'R8 GPS spike',
                scenario: 'gps_spike',
                target: `p95 < ${gpsTarget}ms`,
                thresholdExpr: `p(95)<${gpsTarget}`,
            },
            {
                label: 'R8 booking health',
                scenario: 'booking_health',
                target: 'p95 < 500ms',
                thresholdExpr: 'p(95)<500',
            }
        );
    }

    return rows;
}
