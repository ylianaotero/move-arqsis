import type { OperatorNotifier } from '../application/ports/OperatorNotifier';
import type { Booking } from '../domain/Booking';

export interface OperatorNotification {
    bookingId: string;
    receivedAt: Date;
}

/**
 * In-memory notifier: enqueues the booking escalated to the Operator (F19).
 * TODO: replace with a pub/sub adapter that publishes the event to a queue/topic consumed by the
 * Operator's inbox.
 */
export class InMemoryOperatorNotifier implements OperatorNotifier {
    private readonly notifications: OperatorNotification[] = [];

    async notifyUnclassifiedBooking(booking: Booking): Promise<void> {
        this.notifications.push({ bookingId: booking.id, receivedAt: new Date() });
    }

    get pending(): readonly OperatorNotification[] {
        return this.notifications;
    }
}
