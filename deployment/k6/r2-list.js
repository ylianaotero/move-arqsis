import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';
const customerId = __ENV.CUSTOMER_ID || 'loadtest-customer-heavy';

const customerBookingsList = new Trend('customer_bookings_list_ms', true);
const operatorClassificationQueue = new Trend('operator_classification_queue_ms', true);

export const options = {
    vus: __ENV.VUS ? Number(__ENV.VUS) : 5,
    duration: __ENV.DURATION || '30s',
    thresholds: {
        customer_bookings_list_ms: ['p(95)<500'],
        operator_classification_queue_ms: ['p(95)<500'],
        http_req_failed: ['rate<0.01'],
    },
};

export default function () {
    const customerRes = http.get(
        `${baseUrl}/bookings?customerId=${customerId}&page=1&pageSize=50`
    );
    check(customerRes, { 'customer bookings list 200': (r) => r.status === 200 });
    customerBookingsList.add(customerRes.timings.duration);

    const operatorRes = http.get(
        `${baseUrl}/bookings?status=REQUIRES_MANUAL_CLASSIFICATION&page=1&pageSize=50`
    );
    check(operatorRes, { 'operator classification queue 200': (r) => r.status === 200 });
    operatorClassificationQueue.add(operatorRes.timings.duration);

    sleep(0.1);
}
