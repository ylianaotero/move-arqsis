import express, { type Express, type Request, type Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';

export interface GatewayTargets {
    /** Base URL of the core service (bookings + catalog). */
    core: string;
    /** Base URL of the transfers service. */
    transfers: string;
    /** Base URL of the telemetry service (GPS + alerts). */
    telemetry: string;
}

/**
 * MOVE HTTP gateway: the single external entry point. It hosts no domain logic; each path prefix is
 * forwarded over the network to the service that owns it (ADR 002). `api` runs in its own container
 * and consumes the other services by URL, so it does not depend on them at build time.
 */
export function createGatewayApp(targets: GatewayTargets): Express {
    const app = express();

    app.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({ status: 'ok', service: 'api-gateway' });
    });

    app.use('/bookings', createPrefixProxy(targets.core, '/bookings'));
    app.use('/catalog', createPrefixProxy(targets.core, '/catalog'));
    app.use('/transfers', createPrefixProxy(targets.transfers, '/transfers'));
    app.use('/telemetry', createPrefixProxy(targets.telemetry, '/telemetry'));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });

    return app;
}

function createPrefixProxy(target: string, prefix: string) {
    return createProxyMiddleware({
        target,
        changeOrigin: true,
        pathRewrite: (path) => `${prefix}${path}`,
    });
}
