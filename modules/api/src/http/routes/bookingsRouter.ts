import { BookingValidationError, type Booking, type CompanyBookingGoodInput } from '@move/bookings';
import { Router, type Request, type Response } from 'express';

import type { BookingsModule } from '../../bootstrap/bookingsModule';
import { asyncHandler } from '../asyncHandler';
import { methodNotAllowed } from '../methodNotAllowed';

interface IndividualBookingGoodRequestBody {
    description?: unknown;
    value?: unknown;
    size?: unknown;
}

type CategoryNameResolver = (categoryId: string | null) => string | null;

/**
 * Routes owned by the bookings module. Bookings are exposed as a collection resource at `/bookings`.
 * The customer role is discriminated by the optional `companyId`: when absent the booking belongs to
 * an individual customer (F4.1); when present it belongs to a company customer (F4.2).
 */
export function createBookingsRouter(bookings: BookingsModule): Router {
    const router = Router();
    const categoryNameById = new Map(bookings.categories.map((category) => [category.id, category.nameEs]));
    const resolveCategoryName: CategoryNameResolver = (categoryId) =>
        categoryId === null ? null : categoryNameById.get(categoryId) ?? null;

    router
        .route('/')
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const companyId = parseOptionalCompanyId(req.body);

                if (companyId !== undefined) {
                    if (!bookings.createCompanyBooking) {
                        throw new BookingValidationError(['Company bookings are not available.']);
                    }
                    const booking = await bookings.createCompanyBooking.execute(
                        parseCreateCompanyBooking(req.body, companyId)
                    );
                    res.status(201).json(serializeBooking(booking, resolveCategoryName));
                    return;
                }

                const booking = await bookings.createIndividualBooking.execute(
                    parseCreateIndividualBooking(req.body)
                );
                res.status(201).json(serializeBooking(booking, resolveCategoryName));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['POST']);
        });

    return router;
}

function parseCreateCompanyBooking(
    rawBody: unknown,
    companyId: string
): {
    customerId: string;
    companyId: string;
    goods: CompanyBookingGoodInput[];
    date: Date;
    origin: string;
    destination: string;
} {
    const body = (rawBody ?? {}) as Record<string, unknown>;
    return {
        customerId: requireString(body.customerId, 'customerId'),
        companyId,
        goods: parseCompanyGoods(body.goods),
        date: parseDate(body.date, 'date'),
        origin: requireString(body.origin, 'origin'),
        destination: requireString(body.destination, 'destination'),
    };
}

function parseCompanyGoods(value: unknown): CompanyBookingGoodInput[] {
    if (!Array.isArray(value)) {
        throw new BookingValidationError(['goods must be an array.']);
    }

    return value.map((rawGood, index) => {
        if (!rawGood || typeof rawGood !== 'object' || Array.isArray(rawGood)) {
            throw new BookingValidationError([`goods[${index}] must be an object.`]);
        }
        const good = rawGood as Record<string, unknown>;

        if (good.goodId !== undefined) {
            if (
                good.description !== undefined ||
                good.categoryId !== undefined ||
                good.value !== undefined ||
                good.size !== undefined
            ) {
                throw new BookingValidationError([
                    `goods[${index}] must provide either goodId or ad-hoc details, not both.`,
                ]);
            }
            return { goodId: requireString(good.goodId, `goods[${index}].goodId`) };
        }

        const parsed: CompanyBookingGoodInput = {
            description: requireString(good.description, `goods[${index}].description`),
            categoryId: requireString(good.categoryId, `goods[${index}].categoryId`),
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

function parseOptionalCompanyId(rawBody: unknown): string | undefined {
    const body = (rawBody ?? {}) as Record<string, unknown>;
    const value = body.companyId;
    if (value === undefined || value === null) {
        return undefined;
    }
    if (typeof value !== 'string' || !value.trim()) {
        throw new BookingValidationError(['companyId must be a non-empty string when provided.']);
    }
    return value.trim();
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

function serializeBooking(booking: Booking, resolveCategoryName: CategoryNameResolver): object {
    return {
        id: booking.id,
        customerId: booking.customerId,
        companyId: booking.companyId,
        origin: booking.origin,
        destination: booking.destination,
        date: booking.date.toISOString(),
        inferredCategoryId: booking.inferredCategoryId,
        inferredCategoryName: resolveCategoryName(booking.inferredCategoryId),
        goods: booking.goods.map((good) => ({
            description: good.description,
            value: good.value,
            size: good.size,
            categoryId: good.categoryId,
            categoryName: resolveCategoryName(good.categoryId),
        })),
        status: booking.status,
        createdAt: booking.createdAt.toISOString(),
    };
}
