import http from 'k6/http';
import { check, sleep } from 'k6';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';
const customerId = __ENV.CUSTOMER_ID || 'loadtest-customer-heavy';
const bookingId = __ENV.BOOKING_ID || 'loadtest-booking-00000000';

export const options = {
    scenarios: {
        customer_bookings_list: {
            executor: 'constant-vus',
            vus: 3,
            duration: '30s',
            exec: 'listCustomerBookings',
        },
        operator_classification_queue: {
            executor: 'constant-vus',
            vus: 2,
            duration: '30s',
            exec: 'listOperatorClassificationQueue',
        },
        booking_detail: {
            executor: 'constant-vus',
            vus: 2,
            duration: '30s',
            exec: 'getBookingDetail',
        },
    },
    thresholds: {
        'http_req_duration{scenario:customer_bookings_list}': ['p(95)<500'],
        'http_req_duration{scenario:operator_classification_queue}': ['p(95)<500'],
        'http_req_duration{scenario:booking_detail}': ['p(95)<300'],
        http_req_failed: ['rate<0.01'],
    },
};

export function listCustomerBookings() {
    const res = http.get(
        `${baseUrl}/bookings?customerId=${customerId}&page=1&pageSize=50`,
        { tags: { scenario: 'customer_bookings_list' } }
    );
    check(res, { 'customer bookings list 200': (r) => r.status === 200 });
    sleep(0.2);
}

export function listOperatorClassificationQueue() {
    const res = http.get(
        `${baseUrl}/bookings?status=REQUIRES_MANUAL_CLASSIFICATION&page=1&pageSize=50`,
        { tags: { scenario: 'operator_classification_queue' } }
    );
    check(res, { 'operator classification queue 200': (r) => r.status === 200 });
    sleep(0.2);
}

export function getBookingDetail() {
    const res = http.get(`${baseUrl}/bookings/${bookingId}`, {
        tags: { scenario: 'booking_detail' },
    });
    check(res, { 'booking detail 200': (r) => r.status === 200 });
    sleep(0.2);
}
