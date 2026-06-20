import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const baseUrl = __ENV.BASE_URL || 'http://localhost:3000';
const bookingId = __ENV.BOOKING_ID || 'loadtest-booking-00000000';

const detail = new Trend('booking_detail_ms', true);

export const options = {
    vus: __ENV.VUS ? Number(__ENV.VUS) : 5,
    duration: __ENV.DURATION || '30s',
    thresholds: {
        booking_detail_ms: ['p(95)<300'],
        http_req_failed: ['rate<0.01'],
    },
};

export default function () {
    const res = http.get(`${baseUrl}/bookings/${bookingId}`);
    check(res, { 'booking detail 200': (r) => r.status === 200 });
    detail.add(res.timings.duration);
    sleep(0.1);
}
