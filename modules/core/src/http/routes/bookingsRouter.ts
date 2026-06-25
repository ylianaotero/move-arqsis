import {
    BookingStatus,
    BookingValidationError,
    parseGeoLocation,
    validateDistinctGeoLocations,
    validateGeoLocation,
    type Booking,
    type BookingListItem,
    type QueryBookings,
} from '@move/bookings';
import type { GeoLocation } from '@move/shared/domain';
import type { AssignedResourcesStore } from '@move/bookings';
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
 * F4.1 (individual) vs F4.2 (company user) se discrimina por el rol del usuario autenticado.
 *
 * F19: `GET /bookings?status=REQUIRES_MANUAL_CLASSIFICATION` sin customerId (paginado FIFO).
 * Listado global: `GET /bookings?pageSize=50` sin customerId (paginado, más recientes primero).
 * Con `customerId` → listado F7 del cliente. Quién puede llamar cada variante lo define el gateway (módulo api).
 */
import { Role } from '@move/shared/domain';
import { requireRole } from '@move/shared/infrastructure';

export function createBookingsRouter(
    bookings: BookingsModule,
    assignedResourcesStore: AssignedResourcesStore
): Router {
    const router = Router();
    const categoryNameById = new Map(bookings.categories.map((category) => [category.id, category.nameEs]));
    const resolveCategoryName: CategoryNameResolver = (categoryId) =>
        categoryId === null ? null : categoryNameById.get(categoryId) ?? null;

    router
        .route('/')
        .get(
            requireRole([Role.Administrator, Role.Operator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const page = await bookings.queryBookings.list(parseBookingListQuery(req.query));
                res.status(200).json({
                    items: page.items.map((item) => serializeBookingListItem(item, resolveCategoryName)),
                    page: page.page,
                    pageSize: page.pageSize,
                    totalItems: page.totalItems,
                    totalPages: page.totalPages,
                });
            })
        )
        .post(
            requireRole([Role.Company, Role.Individual]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const role = resolveUserRole(req);

                if (role === Role.Company) {
                    const booking = await bookings.createCompanyBooking.execute(
                        parseCreateCompanyBooking(req.body)
                    );
                    res.status(201).json(
                        await serializeBookingDetail(
                            booking,
                            resolveCategoryName,
                            assignedResourcesStore
                        )
                    );
                    return;
                }

                const userId = resolveUserId(req);
                if (!userId) {
                    res.status(401).json({ error: 'Unauthorized' });
                    return;
                }

                const booking = await bookings.createIndividualBooking.execute(
                    parseCreateIndividualBooking(req.body, userId)
                );
                res.status(201).json(
                    await serializeBookingDetail(
                        booking,
                        resolveCategoryName,
                        assignedResourcesStore
                    )
                );
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'POST']);
        });

    router
        .route('/:bookingId/classify')
        .post(
            requireRole([Role.Operator, Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const body = (req.body ?? {}) as Record<string, unknown>;
                const assignments = parseAssignments(body.assignments);
                const booking = await bookings.classifyBookingByOperator.execute({
                    bookingId: req.params.bookingId,
                    assignments,
                });
                res.status(200).json(
                    await serializeBookingDetail(
                        booking,
                        resolveCategoryName,
                        assignedResourcesStore
                    )
                );
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['POST']);
        });

    router
        .route('/:bookingId/reject')
        .post(
            requireRole([Role.Operator, Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const booking = await bookings.rejectBookingByOperator.execute({
                    bookingId: req.params.bookingId,
                });
                res.status(200).json(
                    await serializeBookingDetail(
                        booking,
                        resolveCategoryName,
                        assignedResourcesStore
                    )
                );
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['POST']);
        });

    router
        .route('/:bookingId/payments')
        .post(
            requireRole([Role.Company, Role.Individual]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const role = resolveUserRole(req);
                const customerId = role === Role.Company ? req.body.customerId : resolveUserId(req);

                if (!customerId && role === Role.Individual) {
                    res.status(401).json({ error: 'Unauthorized' });
                    return;
                }

                if (!req.body.paymentMethodId || typeof req.body.paymentMethodId !== 'string') {
                    res.status(400).json({ error: 'paymentMethodId string is required' });
                    return;
                }

                const response = await bookings.processBookingPayment.execute({
                    bookingId: req.params.bookingId,
                    customerId: role === Role.Company ? req.body.customerId : customerId!,
                    paymentMethodId: req.body.paymentMethodId,
                });
                res.status(200).json(response);
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['POST']);
        });

    router
        .route('/:bookingId')
        .get(
            requireRole([Role.Company, Role.Individual, Role.Operator, Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const booking = await bookings.queryBookings.getById(req.params.bookingId);
                res.status(200).json(
                    await serializeBookingDetail(
                        booking,
                        resolveCategoryName,
                        assignedResourcesStore
                    )
                );
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET']);
        });

    return router;
}

function parseBookingListQuery(query: Request['query']): Parameters<QueryBookings['list']>[0] {
    const customerId =
        typeof query.customerId === 'string' && query.customerId.trim().length > 0
            ? query.customerId.trim()
            : undefined;

    return {
        customerId,
        status: parseOptionalStatus(query.status),
        dateFrom: parseOptionalQueryDate(query.dateFrom, 'dateFrom'),
        dateTo: parseOptionalQueryDate(query.dateTo, 'dateTo'),
        createdFrom: parseOptionalQueryDate(query.createdFrom, 'createdFrom'),
        createdTo: parseOptionalQueryDate(query.createdTo, 'createdTo'),
        page: parseOptionalQueryPage(query.page),
        pageSize: parseOptionalQueryPageSize(query.pageSize),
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

function parseRouteGeoLocations(body: Record<string, unknown>): {
    origin: ReturnType<typeof parseGeoLocation>;
    destination: ReturnType<typeof parseGeoLocation>;
} {
    const errors = [
        ...validateGeoLocation(body.origin, 'origin'),
        ...validateGeoLocation(body.destination, 'destination'),
    ];
    if (errors.length > 0) {
        throw new BookingValidationError(errors);
    }
    const origin = parseGeoLocation(body.origin, 'origin');
    const destination = parseGeoLocation(body.destination, 'destination');
    const distinctErrors = validateDistinctGeoLocations(origin, destination);
    if (distinctErrors.length > 0) {
        throw new BookingValidationError(distinctErrors);
    }
    return { origin, destination };
}

function parseCreateCompanyBooking(rawBody: unknown): {
    customerId: string;
    goods: string[];
    date: Date;
    origin: GeoLocation;
    destination: GeoLocation;
} {
    const body = (rawBody ?? {}) as Record<string, unknown>;
    const { origin, destination } = parseRouteGeoLocations(body);
    return {
        customerId: requireString(body.customerId, 'customerId'),
        goods: parseCompanyGoods(body.goods),
        date: parseDate(body.date, 'date'),
        origin,
        destination,
    };
}

function parseCompanyGoods(value: unknown): string[] {
    if (!Array.isArray(value)) {
        throw new BookingValidationError(['goods must be an array.']);
    }

    return value.map((rawGood, index) => {
        if (typeof rawGood === 'string') {
            return requireString(rawGood, `goods[${index}]`);
        }
        if (rawGood && typeof rawGood === 'object' && !Array.isArray(rawGood)) {
            throw new BookingValidationError([
                `goods[${index}] must be a preregistered good id (string), not an object.`,
            ]);
        }
        throw new BookingValidationError([`goods[${index}] must be a non-empty string.`]);
    });
}

function resolveUserRole(req: Request): Role {
    const localUser = (req as { localUser?: { role?: Role } }).localUser;
    return (req.headers['x-user-role'] as Role) || localUser?.role || Role.Individual;
}

function resolveUserId(req: Request): string | undefined {
    const headerId = req.headers['x-user-id'];
    if (typeof headerId === 'string' && headerId.trim().length > 0) {
        return headerId.trim();
    }
    return (req as { localUser?: { id?: string } }).localUser?.id;
}

function parseCreateIndividualBooking(
    rawBody: unknown,
    customerId: string
): {
    customerId: string;
    origin: GeoLocation;
    destination: GeoLocation;
    date: Date;
    goods: Array<{ description: string; value?: number; size?: number }>;
} {
    const body = (rawBody ?? {}) as Record<string, unknown>;
    const { origin, destination } = parseRouteGeoLocations(body);
    return {
        customerId,
        origin,
        destination,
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

function parseOptionalQueryPage(value: unknown): number | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
        throw new BookingValidationError(['page must be a positive integer.']);
    }
    return Number.parseInt(value, 10);
}

function parseOptionalQueryPageSize(value: unknown): number | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
        throw new BookingValidationError(['pageSize must be a positive integer.']);
    }
    return Number.parseInt(value, 10);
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

function serializeBookingListItem(
    item: BookingListItem,
    resolveCategoryName: CategoryNameResolver
): object {
    return {
        id: item.id,
        customerId: item.customerId,
        origin: serializeGeoLocation(item.origin),
        destination: serializeGeoLocation(item.destination),
        date: item.date.toISOString(),
        inferredCategoryId: item.inferredCategoryId,
        inferredCategoryName: resolveCategoryName(item.inferredCategoryId),
        goodsCount: item.goodsCount,
        status: item.status,
        cost: item.cost,
        createdAt: item.createdAt.toISOString(),
    };
}

function serializeGeoLocation(location: GeoLocation): object {
    return {
        ...(location.label ? { label: location.label } : {}),
        latitude: location.latitude,
        longitude: location.longitude,
    };
}

function serializeAssignedResources(
    resources: Awaited<ReturnType<AssignedResourcesStore['get']>>
): object | null {
    if (!resources) {
        return null;
    }
    return {
        transferId: resources.transferId,
        vehicleId: resources.vehicleId,
        driverId: resources.driverId,
        assignedAt: resources.assignedAt.toISOString(),
    };
}

async function serializeBookingDetail(
    booking: Booking,
    resolveCategoryName: CategoryNameResolver,
    assignedResourcesStore: AssignedResourcesStore
): Promise<object> {
    const assignedResources = await assignedResourcesStore.get(booking.id);
    return {
        id: booking.id,
        customerId: booking.customerId,
        origin: serializeGeoLocation(booking.origin),
        destination: serializeGeoLocation(booking.destination),
        date: booking.date.toISOString(),
        inferredCategoryId: booking.inferredCategoryId,
        inferredCategoryName: resolveCategoryName(booking.inferredCategoryId),
        cost: booking.cost,
        assignedResources: serializeAssignedResources(assignedResources),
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
