import express, { type Express, type Request, type Response } from 'express';
import { createServer, type Server } from 'http';

import {
    bootstrapTelemetryRuntime,
    type CreateTelemetryRuntimeOptions,
    type TelemetryModule,
} from '../bootstrap/telemetryModule';
import { createAlertsRouter } from './alertsRouter';
import { createGpsRouter } from './gpsRouter';
import { errorHandler } from './middleware/errorHandler';

const MAX_BODY_SIZE = '1mb';

export function createTelemetryApp(module: TelemetryModule): Express {
    const app = express();
    app.use(express.json({ limit: MAX_BODY_SIZE }));

    app.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({ status: 'ok', service: 'telemetry' });
    });

    app.use('/telemetry/gps', createGpsRouter(module));
    app.use('/telemetry/alerts', createAlertsRouter(module));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });
    app.use(errorHandler);

    return app;
}

export async function createTelemetryServer(
    options: CreateTelemetryRuntimeOptions = {}
): Promise<Server> {
    const { module } = await bootstrapTelemetryRuntime(options);
    return createServer(createTelemetryApp(module));
}
