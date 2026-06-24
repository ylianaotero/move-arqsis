import { BookingStatus, type Booking } from '../domain/Booking';
import { BookingNotFoundError, BookingStateConflictError } from '../domain/errors';
import type { EventPublisher } from '@move/shared/application';
import {
    BOOKING_REJECTED,
    formatGeoLocationLabel,
    type BookingRejectedPayload,
} from '@move/shared/domain';

import type { BookingRepository } from './ports/BookingRepository';

export interface RejectBookingByOperatorInput {
    bookingId: string;
}

export interface RejectBookingByOperatorDeps {
    repository: BookingRepository;
    eventPublisher: EventPublisher;
}

/**
 * F19 — el operador determina que MOVE no puede transportar el bien.
 * Cambia el estado a REJECTED y publica bookings.rejected para el envío de correo.
 */
export class RejectBookingByOperator {
    constructor(private readonly deps: RejectBookingByOperatorDeps) {}

    async execute(input: RejectBookingByOperatorInput): Promise<Booking> {
        const booking = await this.deps.repository.findById(input.bookingId.trim());
        if (!booking) {
            throw new BookingNotFoundError();
        }
        if (booking.status !== BookingStatus.RequiresManualClassification) {
            throw new BookingStateConflictError(
                'Only bookings that require manual classification can be rejected by an operator.'
            );
        }

        booking.status = BookingStatus.Rejected;
        booking.inferredCategoryId = null;
        await this.deps.repository.save(booking);

        const payload: BookingRejectedPayload = {
            bookingId: booking.id,
            customerId: booking.customerId,
            companyId: booking.companyId,
            origin: formatGeoLocationLabel(booking.origin),
            destination: formatGeoLocationLabel(booking.destination),
            date: booking.date.toISOString(),
        };
        await this.deps.eventPublisher.publish({
            topic: BOOKING_REJECTED,
            payload,
            occurredAt: new Date(),
        });

        return booking;
    }
}