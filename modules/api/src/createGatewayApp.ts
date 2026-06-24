import express, { type Express, type Request, type Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { createAuthRouter } from './http/controllers/AuthController';
import { createUsersRouter } from './http/controllers/UsersController';
import { createAuthMiddleware } from './infrastructure/auth0/Auth0Middleware';
import { UserRepository } from './domain/User';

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
export function createGatewayApp(targets: GatewayTargets, userRepository: UserRepository): Express {
    const app = express();

    app.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({ status: 'ok', service: 'api-gateway' });
    });

    const authMiddleware = createAuthMiddleware(userRepository);
    const usersRouter = createUsersRouter(userRepository, authMiddleware);
    const authRouter = createAuthRouter(userRepository);

    app.use('/auth', authRouter);
    app.use('/users', usersRouter);

    // Protect all downstream services with authMiddleware
    app.use('/bookings', authMiddleware, createPrefixProxy(targets.core, '/bookings'));
    app.use('/catalog', authMiddleware, createPrefixProxy(targets.core, '/catalog'));
    app.use('/transfers', authMiddleware, createPrefixProxy(targets.transfers, '/transfers'));
    app.use('/telemetry', createPrefixProxy(targets.telemetry, '/telemetry'));

    app.use((err: any, _req: Request, res: Response, _next: express.NextFunction) => {
        if (err.name === 'UnauthorizedError') {
            res.status(401).json({ error: 'Invalid or missing token' });
            return;
        }
        res.status(500).json({ error: 'Internal server error' });
    });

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
        on: {
            proxyReq: (proxyReq: any, req: any, _res: any) => {
                const localUser = req.localUser;
                if (localUser) {
                    proxyReq.setHeader('x-user-id', localUser.id);
                    proxyReq.setHeader('x-user-role', localUser.role);
                }
            }
        }
    });
}
