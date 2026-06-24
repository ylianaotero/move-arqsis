import type { EventPublisher } from '@move/shared/application';
import {
    BOOKING_REQUIRES_CLASSIFICATION,
    formatGeoLocationLabel,
    type BookingRequiresClassificationPayload,
} from '@move/shared/domain';

import type { OperatorNotifier } from '../application/ports/OperatorNotifier';
import type { Booking } from '../domain/Booking';

function toPayload(booking: Booking): BookingRequiresClassificationPayload {
    return {
        bookingId: booking.id,
        customerId: booking.customerId,
        companyId: booking.companyId,
        origin: formatGeoLocationLabel(booking.origin),
        destination: formatGeoLocationLabel(booking.destination),
        date: booking.date.toISOString(),
        goods: booking.goods.map((good) => ({
            description: good.description,
            categoryId: null,
        })),
    };
}

/**
 * Adaptador publish–subscribe: F4.1 publica; el inbox del operador (F19) consume.
 */
export class EventBusOperatorNotifier implements OperatorNotifier {
    constructor(private readonly publisher: EventPublisher) {}

    async notifyUnclassifiedBooking(booking: Booking): Promise<void> {
        await this.publisher.publish({
            topic: BOOKING_REQUIRES_CLASSIFICATION,
            payload: toPayload(booking),
            occurredAt: new Date(),
        });
    }
}