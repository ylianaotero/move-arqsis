import type { GoodInput, Good } from '../domain/Good';
import { createGood } from '../domain/Good';
import { BookingValidationError } from '../domain/errors';
import {
    BookingStatus,
    allGoodsClassified,
    inferBookingCategoryFromGoods,
    type Booking,
} from '../domain/Booking';
import type { Clock } from './ports/Clock';
import type { GoodsClassifier } from './ports/GoodsClassifier';
import type { IdGenerator } from './ports/IdGenerator';
import type { OperatorNotifier } from './ports/OperatorNotifier';
import type { BookingRepository } from './ports/BookingRepository';

export interface CreateIndividualBookingInput {
    customerId: string;
    origin: string;
    destination: string;
    date: Date;
    goods: GoodInput[];
}

export interface CreateIndividualBookingDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    classifier: GoodsClassifier;
    repository: BookingRepository;
    operatorNotifier: OperatorNotifier;
}

/**
 * Use case F4.1 (Individual Customer role - Create booking).
 *
 * Flow:
 *  1. Validates the data (future date, origin/destination, at least one good with a description).
 *  2. Creates and persists the booking in PENDING_CLASSIFICATION status.
 *  3. Classifies each good's description through the {@link GoodsClassifier}
 *     (Pipes & Filters + Strategy, ADR 003; strategy swappable per R10).
 *  4. If every good gets a MOVE category -> infers the booking category from its goods and
 *     becomes READY_FOR_PAYMENT.
 *     If any could not be determined -> REQUIRES_MANUAL_CLASSIFICATION and an Operator is
 *     notified (F19) in a non-blocking way (the spec requires < 1 s).
 *
 * Availability (R7): if the classifier fails, the error is not propagated; the good stays
 * without a category and the booking is escalated to the Operator, keeping the flow operational
 * in a degraded mode.
 */
export class CreateIndividualBooking {
    constructor(private readonly deps: CreateIndividualBookingDeps) {}

    async execute(input: CreateIndividualBookingInput): Promise<Booking> {
        this.validate(input);

        const booking: Booking = {
            id: this.deps.idGenerator.next(),
            customerId: input.customerId,
            origin: input.origin.trim(),
            destination: input.destination.trim(),
            date: input.date,
            inferredCategoryId: null,
            goods: input.goods.map(createGood),
            status: BookingStatus.PendingClassification,
            createdAt: this.deps.clock.now(),
        };
        await this.deps.repository.save(booking);

        for (const good of booking.goods) {
            good.categoryId = await this.classifyGood(good);
        }

        if (allGoodsClassified(booking)) {
            booking.inferredCategoryId = inferBookingCategoryFromGoods(booking.goods);
            booking.status = BookingStatus.ReadyForPayment;
            await this.deps.repository.save(booking);
        } else {
            booking.inferredCategoryId = null;
            booking.status = BookingStatus.RequiresManualClassification;
            await this.deps.repository.save(booking);
            await this.deps.operatorNotifier.notifyUnclassifiedBooking(booking);
        }

        return booking;
    }

    private async classifyGood(good: Good): Promise<string | null> {
        try {
            const result = await this.deps.classifier.classify(good.description);
            return result.categoryId;
        } catch {
            // Degraded mode (R7): on a classifier failure, the booking is escalated to the Operator.
            return null;
        }
    }

    private validate(input: CreateIndividualBookingInput): void {
        const errors: string[] = [];

        if (!input.origin?.trim()) {
            errors.push('Origin is required.');
        }
        if (!input.destination?.trim()) {
            errors.push('Destination is required.');
        }

        if (!(input.date instanceof Date) || Number.isNaN(input.date.getTime())) {
            errors.push('The date is not valid.');
        } else if (input.date.getTime() <= this.deps.clock.now().getTime()) {
            errors.push('The date must be in the future.');
        }

        if (!input.goods || input.goods.length === 0) {
            errors.push('At least one good to transport is required.');
        } else {
            input.goods.forEach((good, index) => {
                if (!good.description?.trim()) {
                    errors.push(`Good #${index + 1} has no description.`);
                }
            });
        }

        if (errors.length > 0) {
            throw new BookingValidationError(errors);
        }
    }
}
