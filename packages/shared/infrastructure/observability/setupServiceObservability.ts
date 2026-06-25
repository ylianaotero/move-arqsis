import type { Logger } from '../../application/Logger';
import { createLogger } from './createLogger';
import { createMetricsRegistry, type MoveMetricsRegistry } from './createMetricsRegistry';
import { httpMetricsMiddleware } from './httpMetricsMiddleware';
import { registerMetricsRoute, type MetricsCapableApp } from './registerMetricsRoute';

export interface ServiceObservability {
    logger: Logger;
    metrics: MoveMetricsRegistry;
}

/** Creates logger and metrics registry without wiring HTTP routes yet. */
export function createServiceObservability(serviceName: string): ServiceObservability {
    return {
        logger: createLogger(serviceName),
        metrics: createMetricsRegistry(serviceName),
    };
}

/** Wires HTTP metrics middleware and GET /metrics for a service (R4). */
export function setupServiceObservability(
    app: MetricsCapableApp,
    serviceName: string,
    existing?: ServiceObservability
): ServiceObservability {
    const observability = existing ?? createServiceObservability(serviceName);
    app.use(httpMetricsMiddleware(observability.metrics));
    registerMetricsRoute(app, observability.metrics.registry);
    return observability;
}
