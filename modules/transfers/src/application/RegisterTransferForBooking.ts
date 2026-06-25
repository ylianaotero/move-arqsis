import type { Clock, IdGenerator } from '@move/shared/application';
import type { BookingReadyForTransferPayload } from '@move/shared/domain';
import { formatGeoLocationLabel } from '@move/shared/domain';

import { TransferStatus, type Transfer } from '../domain/Transfer';
import type { TransferRepository } from './ports/TransferRepository';

export interface RegisterTransferForBookingDeps {
    repository: TransferRepository;
    idGenerator: IdGenerator;
    clock: Clock;
}

/**
 * Opens the transfer that will fulfil a booking. The trigger arrives as a booking event over the
 * bus, so transfers never reads the bookings tables directly. Idempotent on `bookingId` to tolerate
 * redelivery from the broker.
 */
export class RegisterTransferForBooking {
    constructor(private readonly deps: RegisterTransferForBookingDeps) {}

    async fromBooking(payload: BookingReadyForTransferPayload): Promise<Transfer> {
        const existing = await this.deps.repository.findByBookingId(payload.bookingId);
        if (existing) {
            return existing;
        }

        const categories = payload.categories ?? [];

        const transfer: Transfer = {
            id: this.deps.idGenerator.next(),
            bookingId: payload.bookingId,
            customerId: payload.customerId,
            status: TransferStatus.Requested,
            createdAt: this.deps.clock.now(),
            scheduledAt: new Date(payload.date),
            origin: formatGeoLocationLabel(payload.origin),
            originLatitude: payload.origin.latitude,
            originLongitude: payload.origin.longitude,
            destination: formatGeoLocationLabel(payload.destination),
            destinationLatitude: payload.destination.latitude,
            destinationLongitude: payload.destination.longitude,
            goods: payload.goods.map((good) => ({
                description: good.description,
                size: good.size,
                categoryId: good.categoryId,
            })),
            vehicleId: null,
            driverId: null,
            assignedAt: null,
            startedAt: null,
            completedAt: null,
            categories,
            generatesAlerts: categories.some((category) => category.generatesAlerts),
        };
        await this.deps.repository.save(transfer);
        return transfer;
    }
}
