import { BookingValidationError, type Booking } from '@move/bookings';
import { Router, type Request, type Response } from 'express';

import type { BookingsModule } from '../../bootstrap/bookingsModule';
import { asyncHandler } from '../asyncHandler';

interface IndividualBookingGoodRequestBody {
    description?: unknown;
    value?: unknown;
    size?: unknown;
}

/**
 * Routes owned by the bookings module. Each module exposes its own router so `router.ts` only
 * wires them together and adding endpoints does not bloat the app/server setup.
 */
export function createBookingsRouter(bookings: BookingsModule): Router {
    const router = Router();

    router
        .route('/individual')
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const booking = await bookings.createIndividualBooking.execute(
                    parseCreateIndividualBooking(req.body)
                );
                res.status(201).json(serializeBooking(booking));
            })
        )
        .all((_req: Request, res: Response) => {
            res.setHeader('Allow', 'POST');
            res.status(405).json({ error: 'Method not allowed' });
        });

    return router;
}

function parseCreateIndividualBooking(rawBody: unknown): {
    customerId: string;
    origin: string;
    destination: string;
    date: Date;
    goods: Array<{ description: string; value?: number; size?: number }>;
} {
    const body = (rawBody ?? {}) as Record<string, unknown>;
    return {
        customerId: requireString(body.customerId, 'customerId'),
        origin: requireString(body.origin, 'origin'),
        destination: requireString(body.destination, 'destination'),
        date: parseDate(body.date, 'date'),
        goods: parseGoods(body.goods),
    };
}

function requireString(value: unknown, fieldName: string): string {
    if (typeof value !== 'string') {
        throw new BookingValidationError([`${fieldName} must be a string.`]);
    }
    return value;
}

function parseDate(value: unknown, fieldName: string): Date {
    if (typeof value !== 'string') {
        throw new BookingValidationError([`${fieldName} must be an ISO date string.`]);
    }
    return new Date(value);
}

function parseGoods(value: unknown): Array<{ description: string; value?: number; size?: number }> {
    if (!Array.isArray(value)) {
        throw new BookingValidationError(['goods must be an array.']);
    }

    return value.map((rawGood, index) => {
        if (!rawGood || typeof rawGood !== 'object' || Array.isArray(rawGood)) {
            throw new BookingValidationError([`goods[${index}] must be an object.`]);
        }
        const good = rawGood as IndividualBookingGoodRequestBody;
        const parsed: { description: string; value?: number; size?: number } = {
            description: requireString(good.description, `goods[${index}].description`),
        };
        if (good.value !== undefined) {
            parsed.value = requireNumber(good.value, `goods[${index}].value`);
        }
        if (good.size !== undefined) {
            parsed.size = requireNumber(good.size, `goods[${index}].size`);
        }
        return parsed;
    });
}

function requireNumber(value: unknown, fieldName: string): number {
    if (typeof value !== 'number' || Number.isNaN(value)) {
        throw new BookingValidationError([`${fieldName} must be a number.`]);
    }
    return value;
}

function serializeBooking(booking: Booking): object {
    return {
        id: booking.id,
        customerId: booking.customerId,
        origin: booking.origin,
        destination: booking.destination,
        date: booking.date.toISOString(),
        inferredCategoryId: booking.inferredCategoryId,
        goods: booking.goods,
        status: booking.status,
        createdAt: booking.createdAt.toISOString(),
    };
}
