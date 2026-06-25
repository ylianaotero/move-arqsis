import {
    Counter,
    Gauge,
    Histogram,
    Registry,
    collectDefaultMetrics,
} from 'prom-client';

export interface MoveMetricsRegistry {
    registry: Registry;
    httpRequestsTotal: Counter<'method' | 'route' | 'status'>;
    httpRequestDurationSeconds: Histogram<'method' | 'route' | 'status'>;
    domainEventsTotal: Counter<'topic'>;
    bookingsByCategoryTotal: Counter<'category_id'>;
    alertsTotal: Counter<'type'>;
    externalCallDurationSeconds: Histogram<'target' | 'operation' | 'status'>;
    /** R1: F4.2 company bookings by frequent-customer tier. */
    companyBookingsTotal: Counter<'tier'>;
    companyBookingDurationSeconds: Histogram<'tier'>;
    /** R1: current size of the top-N frequent enterprise customer set. */
    topFrequentCustomersCount: Gauge;
}

/** Prometheus registry with MOVE-specific counters and histograms. */
export function createMetricsRegistry(serviceName: string): MoveMetricsRegistry {
    const registry = new Registry();
    registry.setDefaultLabels({ service: serviceName });
    collectDefaultMetrics({ register: registry });

    const httpRequestsTotal = new Counter({
        name: 'http_requests_total',
        help: 'Total HTTP requests processed',
        labelNames: ['method', 'route', 'status'] as const,
        registers: [registry],
    });

    const httpRequestDurationSeconds = new Histogram({
        name: 'http_request_duration_seconds',
        help: 'HTTP request latency in seconds',
        labelNames: ['method', 'route', 'status'] as const,
        buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
        registers: [registry],
    });

    const domainEventsTotal = new Counter({
        name: 'move_domain_events_total',
        help: 'Domain events observed via the event bus',
        labelNames: ['topic'] as const,
        registers: [registry],
    });

    const bookingsByCategoryTotal = new Counter({
        name: 'move_bookings_by_category_total',
        help: 'Bookings created grouped by MOVE category',
        labelNames: ['category_id'] as const,
        registers: [registry],
    });

    const alertsTotal = new Counter({
        name: 'move_alerts_total',
        help: 'Telemetry alerts triggered',
        labelNames: ['type'] as const,
        registers: [registry],
    });

    const externalCallDurationSeconds = new Histogram({
        name: 'move_external_call_duration_seconds',
        help: 'Latency of calls to external systems',
        labelNames: ['target', 'operation', 'status'] as const,
        buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30],
        registers: [registry],
    });

    const companyBookingsTotal = new Counter({
        name: 'move_company_bookings_total',
        help: 'Company bookings created (F4.2) by frequent-customer tier',
        labelNames: ['tier'] as const,
        registers: [registry],
    });

    const companyBookingDurationSeconds = new Histogram({
        name: 'move_company_booking_duration_seconds',
        help: 'End-to-end latency of company booking creation (F4.2) by tier',
        labelNames: ['tier'] as const,
        buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 0.6, 0.7, 1, 2.5, 5, 10],
        registers: [registry],
    });

    const topFrequentCustomersCount = new Gauge({
        name: 'move_top_frequent_customers_count',
        help: 'Number of enterprise customers in the current top-frequent tier (R1)',
        registers: [registry],
    });

    return {
        registry,
        httpRequestsTotal,
        httpRequestDurationSeconds,
        domainEventsTotal,
        bookingsByCategoryTotal,
        alertsTotal,
        externalCallDurationSeconds,
        companyBookingsTotal,
        companyBookingDurationSeconds,
        topFrequentCustomersCount,
    };
}
