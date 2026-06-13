import { Router, type Request, type Response } from 'express';

import type { BookingsModule } from '../bootstrap/bookingsModule';
import type { CatalogModule } from '../bootstrap/catalogModule';
import { createBookingsRouter } from './routes/bookingsRouter';
import { createCatalogRouter } from './routes/catalogRouter';

/**
 * Dependencies (module roots) available to the HTTP layer. As new modules expose
 * endpoints (transfers, payments, telemetry, ...), add them here and mount their router below.
 */
export interface ApiDeps {
    bookings: BookingsModule;
    catalog: CatalogModule;
}

/**
 * Top-level core router. Keeps `createCoreApp` thin: it only mounts one router per module so the
 * routing surface scales without turning the server setup into a catch-all.
 */
export function createRouter(deps: ApiDeps): Router {
    const router = Router();

    router.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({ status: 'ok' });
    });

    router.use('/bookings', createBookingsRouter(deps.bookings));
    router.use('/catalog', createCatalogRouter(deps.catalog));

    return router;
}
