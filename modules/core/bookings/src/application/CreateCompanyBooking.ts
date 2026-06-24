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
import type { PreRegisteredGoodsProvider } from './ports/PreRegisteredGoodsProvider';
import type { BookingCategorySnapshotProvider } from './ports/BookingCategorySnapshotProvider';
import { validateDistinctGeoLocations, validateGeoLocation } from '../domain/geoValidation';
import type { QuoteBooking } from './QuoteBooking';
import { publishBookingCreated } from './publishBookingCreated';

export interface CreateCompanyBookingInput {
    customerId: string;
    companyId: string;
    /** Preregistered good ids (F3) for this company. */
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
}

/**
 * Use case F4.2 (Company Customer role - Create booking).
 *
 * Every good must be a preregistered product id (F3). Category, description,
 * value and size come from the catalog; no text classification runs (that path is F4.1 only).
 *
 * Ownership rule: every referenced good must belong to the booking's company.
 * TODO: validate that the requesting user belongs to that company (requires authentication).
 */
export class CreateCompanyBooking {
    constructor(private readonly deps: CreateCompanyBookingDeps) {}

    async execute(input: CreateCompanyBookingInput): Promise<Booking> {
        this.validate(input);

        const companyId = input.companyId.trim();
        const goods = await Promise.all(
            input.goods.map((goodId, index) =>
                this.resolvePreRegisteredGood(companyId, goodId.trim(), index)
            )
        );

        const booking: Booking = {
            id: this.deps.idGenerator.next(),
            customerId: input.customerId,
            companyId,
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
        await this.deps.quoteBooking.execute(booking);
        await publishBookingCreated(
            this.deps.eventPublisher,
            booking,
            this.deps.categorySnapshotProvider
        );
        return booking;
    }

    private async resolvePreRegisteredGood(
        companyId: string,
        goodId: string,
        index: number
    ): Promise<Good> {
        if (!goodId) {
            throw new BookingValidationError([`goods[${index}] is required.`]);
        }

        const preRegistered = await this.deps.preRegisteredGoods.findById(companyId, goodId);
        if (!preRegistered) {
            throw new BookingValidationError([
                `Pre-registered good "${goodId}" does not exist for company "${companyId}".`,
            ]);
        }
        if (preRegistered.companyId !== companyId) {
            throw new BookingValidationError([
                `Pre-registered good "${goodId}" does not belong to company "${companyId}".`,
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
        if (!input.companyId?.trim()) {
            errors.push('companyId is required.');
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
