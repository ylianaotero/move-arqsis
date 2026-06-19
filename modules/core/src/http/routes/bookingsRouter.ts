import {
    BookingStatus,
    BookingValidationError,
    type Booking,
    type QueryBookings,
    type CompanyBookingGoodInput,
} from '@move/bookings';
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
 *
 * F19 (operador): `GET /bookings?status=REQUIRES_MANUAL_CLASSIFICATION` lista la cola durable;
 * `POST /bookings/:id/classify` y `POST /bookings/:id/reject` completan el flujo manual.
 * Las restricciones por rol se aplicarán en el gateway cuando exista autenticación.
 */
export function createBookingsRouter(bookings: BookingsModule): Router {
    const router = Router();
    const categoryNameById = new Map(bookings.categories.map((category) => [category.id, category.nameEs]));
    const resolveCategoryName: CategoryNameResolver = (categoryId) =>
        categoryId === null ? null : categoryNameById.get(categoryId) ?? null;

    router
        .route('/')
        .get(
            asyncHandler(async (req: Request, res: Response) => {
                const status = parseOptionalStatus(req.query.status);
                if (
                    status === BookingStatus.RequiresManualClassification &&
                    !hasQueryCustomerId(req.query.customerId)
                ) {
                    const pending = await bookings.queryPendingClassification.list();
                    res.status(200).json(
                        pending.map((booking) => serializeBooking(booking, resolveCategoryName))
                    );
                    return;
                }

                const page = await bookings.queryBookings.list(parseBookingQuery(req.query));
                res.status(200).json({
                    items: page.items.map((booking) => serializeBooking(booking, resolveCategoryName)),
                    nextCursor: page.nextCursor,
                });
            })
        )
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const companyId = parseOptionalCompanyId(req.body);

                if (companyId !== undefined) {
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
            methodNotAllowed(res, ['GET', 'POST']);
        });

    router
        .route('/:bookingId/classify')
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const body = (req.body ?? {}) as Record<string, unknown>;
                const assignments = parseAssignments(body.assignments);
                const booking = await bookings.classifyBookingByOperator.execute({
                    bookingId: req.params.bookingId,
                    assignments,
                });
                res.status(200).json(serializeBooking(booking, resolveCategoryName));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['POST']);
        });

    router
        .route('/:bookingId/reject')
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const booking = await bookings.rejectBookingByOperator.execute({
                    bookingId: req.params.bookingId,
                });
                res.status(200).json(serializeBooking(booking, resolveCategoryName));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['POST']);
        });

    router
        .route('/:bookingId')
        .get(
            asyncHandler(async (req: Request, res: Response) => {
                const booking = await bookings.queryBookings.getById(req.params.bookingId);
                res.status(200).json(serializeBooking(booking, resolveCategoryName));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET']);
        });

    return router;
}

function hasQueryCustomerId(value: unknown): boolean {
    return typeof value === 'string' && value.trim().length > 0;
}

function parseBookingQuery(query: Request['query']): Parameters<QueryBookings['list']>[0] {
    return {
        customerId: requireQueryString(query.customerId, 'customerId'),
        status: parseOptionalStatus(query.status),
        dateFrom: parseOptionalQueryDate(query.dateFrom, 'dateFrom'),
        dateTo: parseOptionalQueryDate(query.dateTo, 'dateTo'),
        createdFrom: parseOptionalQueryDate(query.createdFrom, 'createdFrom'),
        createdTo: parseOptionalQueryDate(query.createdTo, 'createdTo'),
        limit: parseOptionalQueryLimit(query.limit),
        cursor: parseOptionalQueryCursor(query.cursor),
    };
}

function parseAssignments(value: unknown): Array<{ goodIndex: number; categoryId: string }> {
    if (!Array.isArray(value)) {
        throw new BookingValidationError(['assignments must be an array.']);
    }
    return value.map((raw, index) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            throw new BookingValidationError([`assignments[${index}] must be an object.`]);
        }
        const item = raw as Record<string, unknown>;
        return {
            goodIndex: requireNonNegativeInteger(item.goodIndex, `assignments[${index}].goodIndex`),
            categoryId: requireString(item.categoryId, `assignments[${index}].categoryId`),
        };
    });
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
                good.value !== undefined ||
                good.size !== undefined
            ) {
                throw new BookingValidationError([
                    `goods[${index}] must provide either goodId or its own description, not both.`,
                ]);
            }
            return { goodId: requireString(good.goodId, `goods[${index}].goodId`) };
        }

        const parsed: CompanyBookingGoodInput = {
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

function parseOptionalQueryDate(value: unknown, fieldName: string): Date | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string') {
        throw new BookingValidationError([`${fieldName} must be an ISO date string.`]);
    }
    return new Date(value);
}

function parseOptionalQueryLimit(value: unknown): number | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
        throw new BookingValidationError(['limit must be a positive integer.']);
    }
    return Number.parseInt(value, 10);
}

function parseOptionalQueryCursor(value: unknown): string | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string' || !value.trim()) {
        throw new BookingValidationError(['cursor must be a non-empty string when provided.']);
    }
    return value.trim();
}

function requireQueryString(value: unknown, fieldName: string): string {
    if (typeof value !== 'string' || !value.trim()) {
        throw new BookingValidationError([`${fieldName} is required.`]);
    }
    return value.trim();
}

function parseOptionalStatus(value: unknown): BookingStatus | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string') {
        throw new BookingValidationError(['status must be a string.']);
    }
    if (!isBookingStatus(value)) {
        throw new BookingValidationError([`status must be one of: ${Object.values(BookingStatus).join(', ')}.`]);
    }
    return value;
}

function isBookingStatus(value: string): value is BookingStatus {
    return (Object.values(BookingStatus) as string[]).includes(value);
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

function requireNonNegativeInteger(value: unknown, fieldName: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
        throw new BookingValidationError([`${fieldName} must be a non-negative integer.`]);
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
        cost: null,
        assignedResources: null,
        flight: null,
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
