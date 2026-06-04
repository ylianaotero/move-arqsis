import express, { type Express, type Request, type Response } from 'express';
import { createServer, type Server } from 'http';

import { createBookingsModule, type BookingsModule } from '../composition/bookingsModule';
import { errorHandler } from './middleware/errorHandler';
import { createRouter } from './router';

const MAX_BODY_SIZE = '1mb';

export interface CreateApiServerOptions {
    bookingsModule?: BookingsModule;
}

/**
 * Builds the Express application. It stays thin on purpose: body parsing, the module router
 * ({@link createRouter}), the not-found fallback and the error handler. Endpoints live in their
 * module routers, decoupled from the use cases through the {@link BookingsModule} composition root,
 * so the transport (Express) can change without touching the domain or application layers.
 */
export function createApiApp(bookingsModule: BookingsModule): Express {
    const app = express();

    app.use(express.json({ limit: MAX_BODY_SIZE }));
    app.use(createRouter({ bookings: bookingsModule }));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({ error: 'Not found' });
    });
    app.use(errorHandler);

    return app;
}

export async function createApiServer(options: CreateApiServerOptions = {}): Promise<Server> {
    const bookingsModule = options.bookingsModule ?? (await createBookingsModule());
    return createServer(createApiApp(bookingsModule));
}
