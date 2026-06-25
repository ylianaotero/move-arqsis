import type { Express, Request, Response } from 'express';
import type { Registry } from 'prom-client';

/** Exposes Prometheus metrics at GET /metrics. */
export function registerMetricsRoute(app: Express, registry: Registry): void {
    app.get('/metrics', async (_req: Request, res: Response) => {
        try {
            res.set('Content-Type', registry.contentType);
            res.end(await registry.metrics());
        } catch (error) {
            res.status(500).json({
                error: error instanceof Error ? error.message : 'Failed to collect metrics',
            });
        }
    });
}
