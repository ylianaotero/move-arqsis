import {
    Counter,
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

    return {
        registry,
        httpRequestsTotal,
        httpRequestDurationSeconds,
        domainEventsTotal,
        bookingsByCategoryTotal,
        alertsTotal,
        externalCallDurationSeconds,
    };
}
