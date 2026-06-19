import { Router, type Request, type Response } from 'express';

import type { BookingsModule } from '../bootstrap/bookingsModule';
import type { CatalogModule } from '../bootstrap/catalogModule';
import { createBookingsRouter } from './routes/bookingsRouter';
import { createCatalogRouter } from './routes/catalogRouter';

export interface ApiDeps {
    bookings: BookingsModule;
    catalog: CatalogModule;
}

export function createRouter(deps: ApiDeps): Router {
    const router = Router();

    router.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({ status: 'ok' });
    });

    router.use('/bookings', createBookingsRouter(deps.bookings));
    router.use('/catalog', createCatalogRouter(deps.catalog));

    return router;
}
