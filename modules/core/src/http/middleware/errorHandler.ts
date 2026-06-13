import { BookingNotFoundError, BookingValidationError } from '@move/bookings';
import { CatalogConflictError, CatalogNotFoundError, CatalogValidationError } from '@move/catalog';
import type { NextFunction, Request, Response } from 'express';

/**
 * Central error handler. Maps domain/transport errors to HTTP status codes so individual route
 * handlers stay focused on the happy path.
 */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
    if (res.headersSent) {
        return;
    }

    if (err instanceof BookingNotFoundError || err instanceof CatalogNotFoundError) {
        res.status(404).json({ error: err.message });
        return;
    }

    if (err instanceof CatalogConflictError) {
        res.status(409).json({ error: err.message });
        return;
    }

    if (err instanceof BookingValidationError || err instanceof CatalogValidationError) {
        res.status(400).json({ error: err.message, details: err.errors });
        return;
    }

    if (isBodyParseError(err)) {
        res.status(400).json({ error: 'Request body must be valid JSON' });
        return;
    }

    res.status(500).json({ error: err instanceof Error ? err.message : 'Unexpected error' });
}

function isBodyParseError(err: unknown): boolean {
    return (
        typeof err === 'object' &&
        err !== null &&
        (err as { type?: unknown }).type === 'entity.parse.failed'
    );
}
