import type { NextFunction, Request, Response } from 'express';

import type { MoveMetricsRegistry } from './createMetricsRegistry';

/** Collapse dynamic path segments to keep Prometheus label cardinality bounded. */
export function normalizeRouteLabel(req: Request): string {
    if (req.route?.path) {
        const base = req.baseUrl ?? '';
        return `${base}${req.route.path}`;
    }

    return req.path
        .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:id')
        .replace(/\/\d+/g, '/:id');
}

/** Records request count and duration for every HTTP response (R4). */
export function httpMetricsMiddleware(metrics: MoveMetricsRegistry) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const start = performance.now();

        res.on('finish', () => {
            const route = normalizeRouteLabel(req);
            const labels = {
                method: req.method,
                route,
                status: String(res.statusCode),
            };
            metrics.httpRequestsTotal.inc(labels);
            metrics.httpRequestDurationSeconds.observe(
                labels,
                (performance.now() - start) / 1000
            );
        });

        next();
    };
}
