import express, { type Express, type Request, type Response } from 'express';

import type { BookingsModule } from '../bootstrap/bookingsModule';
import type { CatalogModule } from '../bootstrap/catalogModule';
import type { AssignedResourcesStore } from '@move/bookings';
import {
    setupServiceObservability,
    type ServiceObservability,
} from '@move/shared/infrastructure';
import { errorHandler } from './middleware/errorHandler';
import { createRouter } from './router';

const MAX_BODY_SIZE = '1mb';

export interface CoreAppDeps {
    bookings: BookingsModule;
    catalog: CatalogModule;
    assignedResourcesStore: AssignedResourcesStore;
}

export interface CoreAppResult {
    app: Express;
    observability: ServiceObservability;
}

export function createCoreApp(deps: CoreAppDeps, existingObservability?: ServiceObservability): CoreAppResult {
    const app = express();
    const observability = setupServiceObservability(app, 'core', existingObservability);

    app.use(express.json({ limit: MAX_BODY_SIZE }));
    app.use(createRouter(deps));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });
    app.use(errorHandler);

    return { app, observability };
}
