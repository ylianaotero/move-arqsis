import { BookingValidationError } from '@move/bookings';
import { Router, type Request, type Response } from 'express';

import type { BookingsModule } from '../../bootstrap/bookingsModule';
import type { InMemoryOperatorInbox } from '@move/bookings';
import { asyncHandler } from '../asyncHandler';
import { methodNotAllowed } from '../methodNotAllowed';

export interface OperatorRouterDeps {
    bookings: BookingsModule;
    operatorInbox: InMemoryOperatorInbox;
}

export function createOperatorRouter(deps: OperatorRouterDeps): Router {
    const router = Router();

    router
        .route('/inbox')
        .get(
            asyncHandler(async (_req: Request, res: Response) => {
                res.status(200).json(deps.operatorInbox.pending);
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET']);
        });

    router
        .route('/bookings/:bookingId/classify')
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const body = (req.body ?? {}) as Record<string, unknown>;
                const assignments = parseAssignments(body.assignments);
                const booking = await deps.bookings.classifyBookingByOperator.execute({
                    bookingId: req.params.bookingId,
                    assignments,
                });
                deps.operatorInbox.remove(booking.id);
                res.status(200).json({ id: booking.id, status: booking.status });
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['POST']);
        });

    router
        .route('/bookings/:bookingId/reject')
        .post(
            asyncHandler(async (req: Request, res: Response) => {
                const booking = await deps.bookings.rejectBookingByOperator.execute({
                    bookingId: req.params.bookingId,
                });
                deps.operatorInbox.remove(booking.id);
                res.status(200).json({ id: booking.id, status: booking.status });
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['POST']);
        });

    return router;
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
            goodIndex: requireNumber(item.goodIndex, `assignments[${index}].goodIndex`),
            categoryId: requireString(item.categoryId, `assignments[${index}].categoryId`),
        };
    });
}

function requireString(value: unknown, fieldName: string): string {
    if (typeof value !== 'string' || !value.trim()) {
        throw new BookingValidationError([`${fieldName} must be a non-empty string.`]);
    }
    return value.trim();
}

function requireNumber(value: unknown, fieldName: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
        throw new BookingValidationError([`${fieldName} must be a non-negative integer.`]);
    }
    return value;
}