import { Router, type Request, type Response } from 'express';

import type { BookingsModule } from '../bootstrap/bookingsModule';
import type { CatalogModule } from '../bootstrap/catalogModule';
import type { AssignedResourcesProjection } from '../bootstrap/assignedResourcesProjection';
import type { InMemoryOperatorInbox } from '@move/bookings';
import { createBookingsRouter } from './routes/bookingsRouter';
import { createCatalogRouter } from './routes/catalogRouter';
import { createOperatorRouter } from './routes/operatorRouter';

export interface ApiDeps {
    bookings: BookingsModule;
    catalog: CatalogModule;
    operatorInbox?: InMemoryOperatorInbox;
    assignedResourcesProjection: AssignedResourcesProjection;
}

export function createRouter(deps: ApiDeps): Router {
    const router = Router();

    router.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({ status: 'ok' });
    });

    router.use(
        '/bookings',
        createBookingsRouter(deps.bookings, deps.assignedResourcesProjection)
    );
    router.use('/catalog', createCatalogRouter(deps.catalog));

    if (deps.operatorInbox) {
        router.use(
            '/operator',
            createOperatorRouter({ bookings: deps.bookings, operatorInbox: deps.operatorInbox })
        );
    }

    return router;
}
