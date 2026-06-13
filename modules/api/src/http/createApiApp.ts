import express, { type Express, type Request, type Response } from 'express';

import type { BookingsModule } from '../bootstrap/bookingsModule';
import type { CatalogModule } from '../bootstrap/catalogModule';
import { errorHandler } from './middleware/errorHandler';
import { createRouter } from './router';

const MAX_BODY_SIZE = '1mb';

export interface ApiAppDeps {
    bookings: BookingsModule;
    catalog: CatalogModule;
}

/** Builds the HTTP facade for the core service dependencies. */
export function createApiApp(deps: ApiAppDeps): Express {
    const app = express();

    app.use(express.json({ limit: MAX_BODY_SIZE }));
    app.use(createRouter({ bookings: deps.bookings, catalog: deps.catalog }));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });
    app.use(errorHandler);

    return app;
}
