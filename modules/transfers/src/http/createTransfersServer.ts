import express, { type Express, type Request, type Response } from 'express';
import { createServer, type Server } from 'http';

import {
    createTransfersModule,
    type CreateTransfersModuleOptions,
    type TransfersModule,
} from '../bootstrap/transfersModule';

const MAX_BODY_SIZE = '1mb';

/** Builds the transfers HTTP app: health probe plus a read-only listing (placeholder for F12–F17). */
export function createTransfersApp(module: TransfersModule): Express {
    const app = express();
    app.use(express.json({ limit: MAX_BODY_SIZE }));

    app.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({ status: 'ok', service: 'transfers' });
    });

    app.get('/transfers', async (_req: Request, res: Response) => {
        const transfers = await module.queryTransfers.list();
        res.status(200).json({ transfers });
    });

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });

    return app;
}

export function createTransfersServer(options: CreateTransfersModuleOptions = {}): Server {
    const module = createTransfersModule(options);
    return createServer(createTransfersApp(module));
}
