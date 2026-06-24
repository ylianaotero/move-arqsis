import { BookingStatus, type Booking } from '../domain/Booking';
import { calculateTransferCost } from '../domain/calculateTransferCost';

import type { BookingRepository } from './ports/BookingRepository';
import type { CategorySurchargeResolver } from './ports/CategorySurchargeResolver';

export interface QuoteBookingDeps {
    repository: BookingRepository;
    surchargeResolver: CategorySurchargeResolver;
}

/**
 * F5 — quotes a booking when it is ready for payment (all goods classified).
 */
export class QuoteBooking {
    constructor(private readonly deps: QuoteBookingDeps) {}

    async execute(booking: Booking): Promise<Booking> {
        if (booking.status !== BookingStatus.ReadyForPayment) {
            return booking;
        }

        const categoryIds = booking.goods
            .map((good) => good.categoryId)
            .filter((categoryId): categoryId is string => categoryId !== null);

        const maxSurchargePercent =
            await this.deps.surchargeResolver.maxSurchargePercentForCategoryIds(categoryIds);

        booking.cost = calculateTransferCost(booking.origin, booking.destination, [
            maxSurchargePercent,
        ]);
        await this.deps.repository.save(booking);
        return booking;
    }
}
