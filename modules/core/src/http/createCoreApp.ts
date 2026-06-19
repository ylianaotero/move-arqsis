import express, { type Express, type Request, type Response } from 'express';

import type { BookingsModule } from '../bootstrap/bookingsModule';
import type { CatalogModule } from '../bootstrap/catalogModule';
import type { AssignedResourcesProjection } from '../bootstrap/assignedResourcesProjection';
import type { InMemoryOperatorInbox } from '@move/bookings';
import { errorHandler } from './middleware/errorHandler';
import { createRouter } from './router';

const MAX_BODY_SIZE = '1mb';

export interface CoreAppDeps {
    bookings: BookingsModule;
    catalog: CatalogModule;
    operatorInbox?: InMemoryOperatorInbox;
    assignedResourcesProjection: AssignedResourcesProjection;
}

export function createCoreApp(deps: CoreAppDeps): Express {
    const app = express();

    app.use(express.json({ limit: MAX_BODY_SIZE }));
    app.use(createRouter(deps));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });
    app.use(errorHandler);

    return app;
}
