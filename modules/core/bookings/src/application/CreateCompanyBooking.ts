import { createPreClassifiedGood, type Good } from '../domain/Good';
import { BookingValidationError } from '../domain/errors';
import {
    BookingStatus,
    inferBookingCategoryFromGoods,
    type Booking,
} from '../domain/Booking';
import type { Clock, EventPublisher, IdGenerator } from '@move/shared/application';
import type { GeoLocation } from '@move/shared/domain';

import type { BookingRepository } from './ports/BookingRepository';
import type { CompanyBookingObserver } from './ports/CompanyBookingObserver';
import type { FrequentCustomerRanking } from './ports/FrequentCustomerRanking';
import type { PreRegisteredGoodsProvider } from './ports/PreRegisteredGoodsProvider';
import type { BookingCategorySnapshotProvider } from './ports/BookingCategorySnapshotProvider';
import { validateDistinctGeoLocations, validateGeoLocation } from '../domain/geoValidation';
import type { QuoteBooking } from './QuoteBooking';
import { publishBookingCreated } from './publishBookingCreated';

export interface CreateCompanyBookingInput {
    /** Company user ID. */
    customerId: string;
    /** Preregistered good ids for this company user. */
    goods: string[];
    date: Date;
    origin: GeoLocation;
    destination: GeoLocation;
}

export interface CreateCompanyBookingDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    preRegisteredGoods: PreRegisteredGoodsProvider;
    repository: BookingRepository;
    eventPublisher: EventPublisher;
    categorySnapshotProvider: BookingCategorySnapshotProvider;
    quoteBooking: QuoteBooking;
    frequentCustomerRanking?: FrequentCustomerRanking;
    companyBookingObserver?: CompanyBookingObserver;
}

/**
 * Use case F4.2 (Company Customer role - Create booking).
 *
 * Every good must be a preregistered product id (F3). Category, description,
 * value and size come from the catalog; no text classification runs (that path is F4.1 only).
 *
 * Ownership rule: every referenced good must belong to the booking's customerId (company user).
 */
export class CreateCompanyBooking {
    constructor(private readonly deps: CreateCompanyBookingDeps) {}

    async execute(input: CreateCompanyBookingInput): Promise<Booking> {
        this.validate(input);

        const userId = input.customerId.trim();
        const started = performance.now();
        const tier =
            this.deps.frequentCustomerRanking &&
            (await this.deps.frequentCustomerRanking.isTopFrequent(userId))
                ? 'top_frequent'
                : 'standard';

        const goods = await Promise.all(
            input.goods.map((goodId, index) =>
                this.resolvePreRegisteredGood(userId, goodId.trim(), index)
            )
        );

        const booking: Booking = {
            id: this.deps.idGenerator.next(),
            customerId: userId,
            origin: input.origin,
            destination: input.destination,
            date: input.date,
            inferredCategoryId: inferBookingCategoryFromGoods(goods),
            goods,
            status: BookingStatus.ReadyForPayment,
            cost: null,
            createdAt: this.deps.clock.now(),
        };
        await this.deps.repository.save(booking);
        await this.deps.frequentCustomerRanking?.recordCompanyBooking(
            userId,
            booking.createdAt
        );
        await this.deps.quoteBooking.execute(booking);
        await publishBookingCreated(
            this.deps.eventPublisher,
            booking,
            this.deps.categorySnapshotProvider
        );
        this.deps.companyBookingObserver?.recordCompanyBooking(
            performance.now() - started,
            tier
        );
        return booking;
    }

    private async resolvePreRegisteredGood(
        userId: string,
        goodId: string,
        index: number
    ): Promise<Good> {
        if (!goodId) {
            throw new BookingValidationError([`goods[${index}] is required.`]);
        }

        const preRegistered = await this.deps.preRegisteredGoods.findById(userId, goodId);
        if (!preRegistered) {
            throw new BookingValidationError([
                `Pre-registered good "${goodId}" does not exist for user "${userId}".`,
            ]);
        }
        if (preRegistered.userId !== userId) {
            throw new BookingValidationError([
                `Pre-registered good "${goodId}" does not belong to user "${userId}".`,
            ]);
        }
        return createPreClassifiedGood({
            description: preRegistered.description,
            categoryId: preRegistered.categoryId,
            value: preRegistered.value ?? undefined,
            size: preRegistered.size ?? undefined,
        });
    }

    private validate(input: CreateCompanyBookingInput): void {
        const errors: string[] = [];

        if (!input.customerId?.trim()) {
            errors.push('customerId is required.');
        }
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

        if (!Array.isArray(input.goods) || input.goods.length === 0) {
            errors.push('At least one good to transport is required.');
        }

        if (errors.length > 0) {
            throw new BookingValidationError(errors);
        }
    }
}
