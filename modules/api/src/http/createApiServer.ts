import express, { type Express, type Request, type Response } from 'express';
import { createServer, type Server } from 'http';

import { createBookingsModule, type BookingsModule } from '../bootstrap/bookingsModule';
import { createCatalogModule, type CatalogModule } from '../bootstrap/catalogModule';
import { createPreRegisteredGoodsProvider } from '../bootstrap/preRegisteredGoodsProvider';
import { errorHandler } from './middleware/errorHandler';
import { createRouter } from './router';

const MAX_BODY_SIZE = '1mb';

export interface CreateApiServerOptions {
    catalogModule?: CatalogModule;
    /** Receives the effective catalog so the override stays wired to the same repository. */
    bookingsModule?: (catalogModule: CatalogModule) => BookingsModule | Promise<BookingsModule>;
}

/**
 * Builds the Express application: body parsing, the module router ({@link createRouter}), the
 * not-found fallback and the error handler.
 */
export function createApiApp(bookingsModule: BookingsModule, catalogModule: CatalogModule): Express {
    const app = express();

    app.use(express.json({ limit: MAX_BODY_SIZE }));
    app.use(createRouter({ bookings: bookingsModule, catalog: catalogModule }));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });
    app.use(errorHandler);

    return app;
}

export async function createApiServer(options: CreateApiServerOptions = {}): Promise<Server> {
    const catalogModule = options.catalogModule ?? createCatalogModule();
    const bookingsModule = options.bookingsModule
        ? await options.bookingsModule(catalogModule)
        : await createBookingsModule({
              preRegisteredGoods: createPreRegisteredGoodsProvider(catalogModule.repository),
          });
    return createServer(createApiApp(bookingsModule, catalogModule));
}
