import type { Request, Response } from 'express';
import type { Registry } from 'prom-client';

/** Minimal app surface to avoid Express type version mismatches across workspaces. */
export type MetricsCapableApp = {
    use: (
        handler: (req: Request, res: Response, next: (error?: unknown) => void) => void
    ) => unknown;
    get: (path: string, handler: (req: Request, res: Response) => void | Promise<void>) => unknown;
};

/** Exposes Prometheus metrics at GET /metrics (R4). */
export function registerMetricsRoute(app: MetricsCapableApp, registry: Registry): void {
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
