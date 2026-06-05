import express, { type Express, type Request, type Response } from 'express';
import { createServer, type Server } from 'http';

import { createBookingsModule, type BookingsModule } from '../bootstrap/bookingsModule';
import { createCatalogModule, type CatalogModule } from '../bootstrap/catalogModule';
import { createPreRegisteredGoodsProvider } from '../bootstrap/preRegisteredGoodsProvider';
import { errorHandler } from './middleware/errorHandler';
import { createRouter } from './router';

const MAX_BODY_SIZE = '1mb';

export interface CreateApiServerOptions {
    bookingsModule?: BookingsModule;
    catalogModule?: CatalogModule;
}

/**
 * Builds the Express application. It stays thin on purpose: body parsing, the module router
 * ({@link createRouter}), the not-found fallback and the error handler. Endpoints live in their
 * module routers, decoupled from the use cases through the {@link BookingsModule} module root,
 * so the transport (Express) can change without touching the domain or application layers.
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
    // Catalog is created first so the bookings module (F4.2) can read the company's pre-registered
    // goods through an adapter, without depending on the catalog module directly.
    const catalogModule = options.catalogModule ?? createCatalogModule();
    const bookingsModule =
        options.bookingsModule ??
        (await createBookingsModule({
            preRegisteredGoods: createPreRegisteredGoodsProvider(catalogModule.repository),
        }));
    return createServer(createApiApp(bookingsModule, catalogModule));
}
