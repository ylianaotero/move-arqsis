import {
    BookingStatus,
    allGoodsClassified,
    inferBookingCategoryFromGoods,
    type Booking,
} from '../domain/Booking';
import {
    BookingNotFoundError,
    BookingStateConflictError,
    BookingValidationError,
} from '../domain/errors';
import type { EventPublisher } from '@move/shared/application';

import type { BookingRepository } from './ports/BookingRepository';
import type { MoveCategoryValidator } from './ports/MoveCategoryValidator';
import type { BookingCategorySnapshotProvider } from './ports/BookingCategorySnapshotProvider';
import type { QuoteBooking } from './QuoteBooking';
import { publishBookingCreated } from './publishBookingCreated';

export interface GoodClassificationAssignment {
    /** Índice del bien en booking.goods (0-based). */
    goodIndex: number;
    categoryId: string;
}

export interface ClassifyBookingByOperatorInput {
    bookingId: string;
    assignments: GoodClassificationAssignment[];
}

export interface ClassifyBookingByOperatorDeps {
    repository: BookingRepository;
    categoryValidator: MoveCategoryValidator;
    eventPublisher: EventPublisher;
    categorySnapshotProvider: BookingCategorySnapshotProvider;
    quoteBooking: QuoteBooking;
}

/**
 * F19 — el operador asigna categorías MOVE a bienes no reconocidos.
 * Si todas quedan clasificadas → READY_FOR_PAYMENT + evento bookings.created.
 */
export class ClassifyBookingByOperator {
    constructor(private readonly deps: ClassifyBookingByOperatorDeps) {}

    async execute(input: ClassifyBookingByOperatorInput): Promise<Booking> {
        const booking = await this.deps.repository.findById(input.bookingId.trim());
        if (!booking) {
            throw new BookingNotFoundError();
        }
        if (booking.status !== BookingStatus.RequiresManualClassification) {
            throw new BookingStateConflictError(
                'Only bookings that require manual classification can be classified by an operator.'
            );
        }

        const errors: string[] = [];
        const unclassifiedIndexes = booking.goods
            .map((good, index) => (good.categoryId === null ? index : null))
            .filter((index): index is number => index !== null);

        if (input.assignments.length !== unclassifiedIndexes.length) {
            errors.push(
                `Expected ${unclassifiedIndexes.length} assignment(s), received ${input.assignments.length}.`
            );
        }

        for (const assignment of input.assignments) {
            if (!Number.isInteger(assignment.goodIndex) || assignment.goodIndex < 0) {
                errors.push(`Invalid goodIndex: ${assignment.goodIndex}.`);
                continue;
            }
            if (!unclassifiedIndexes.includes(assignment.goodIndex)) {
                errors.push(`Good #${assignment.goodIndex + 1} is not pending classification.`);
                continue;
            }
            const categoryId = assignment.categoryId?.trim();
            if (!categoryId) {
                errors.push(`Good #${assignment.goodIndex + 1} requires a categoryId.`);
                continue;
            }
            if (!(await this.deps.categoryValidator.isValidCategoryId(categoryId))) {
                errors.push(`Category "${categoryId}" does not exist in the MOVE catalog.`);
            }
        }

        if (errors.length > 0) {
            throw new BookingValidationError(errors);
        }

        for (const assignment of input.assignments) {
            const good = booking.goods[assignment.goodIndex];
            if (good) {
                good.categoryId = assignment.categoryId.trim();
            }
        }

        if (!allGoodsClassified(booking)) {
            throw new BookingStateConflictError('Not all goods were classified after applying assignments.');
        }

        booking.inferredCategoryId = inferBookingCategoryFromGoods(booking.goods);
        booking.status = BookingStatus.ReadyForPayment;
        await this.deps.repository.save(booking);
        await this.deps.quoteBooking.execute(booking);

        await publishBookingCreated(
            this.deps.eventPublisher,
            booking,
            this.deps.categorySnapshotProvider
        );

        return booking;
    }
}