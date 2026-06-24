import type { GoodInput, Good } from '../domain/Good';
import { createGood } from '../domain/Good';
import { BookingValidationError } from '../domain/errors';
import {
    BookingStatus,
    allGoodsClassified,
    inferBookingCategoryFromGoods,
    type Booking,
} from '../domain/Booking';
import type { Clock, EventPublisher, IdGenerator } from '@move/shared/application';
import type { GeoLocation } from '@move/shared/domain';

import type { GoodsClassifier } from './ports/GoodsClassifier';
import type { OperatorNotifier } from './ports/OperatorNotifier';
import type { BookingRepository } from './ports/BookingRepository';
import type { BookingCategorySnapshotProvider } from './ports/BookingCategorySnapshotProvider';
import type { QuoteBooking } from './QuoteBooking';
import { validateDistinctGeoLocations, validateGeoLocation } from '../domain/geoValidation';
import { publishBookingCreated } from './publishBookingCreated';

export interface CreateIndividualBookingInput {
    customerId: string;
    origin: GeoLocation;
    destination: GeoLocation;
    date: Date;
    goods: GoodInput[];
}

export interface CreateIndividualBookingDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    classifier: GoodsClassifier;
    repository: BookingRepository;
    operatorNotifier: OperatorNotifier;
    eventPublisher: EventPublisher;
    categorySnapshotProvider: BookingCategorySnapshotProvider;
    quoteBooking: QuoteBooking;
}

/**
 * Use case F4.1 (Individual Customer role - Create booking).
 *
 * Flow:
 *  1. Validates the data (future date, origin/destination, at least one good with a description).
 *  2. Creates and persists the booking in PENDING_CLASSIFICATION status.
 *  3. Classifies each good's description through the {@link GoodsClassifier}.
 *  4. If every good gets a MOVE category -> infers the booking category and becomes
 *     READY_FOR_PAYMENT. Otherwise -> REQUIRES_MANUAL_CLASSIFICATION and the Operator is notified.
 */
export class CreateIndividualBooking {
    constructor(private readonly deps: CreateIndividualBookingDeps) {}

    async execute(input: CreateIndividualBookingInput): Promise<Booking> {
        this.validate(input);

        const booking: Booking = {
            id: this.deps.idGenerator.next(),
            customerId: input.customerId,
            companyId: null,
            origin: input.origin,
            destination: input.destination,
            date: input.date,
            inferredCategoryId: null,
            goods: input.goods.map(createGood),
            status: BookingStatus.PendingClassification,
            cost: null,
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
            await this.deps.quoteBooking.execute(booking);
            await publishBookingCreated(
                this.deps.eventPublisher,
                booking,
                this.deps.categorySnapshotProvider
            );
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
            return null;
        }
    }

    private validate(input: CreateIndividualBookingInput): void {
        const errors: string[] = [];

        const originErrors = validateGeoLocation(input.origin, 'origin');
        const destinationErrors = validateGeoLocation(input.destination, 'destination');
        errors.push(...originErrors, ...destinationErrors);
        if (originErrors.length === 0 && destinationErrors.length === 0) {
            errors.push(...validateDistinctGeoLocations(input.origin, input.destination));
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
