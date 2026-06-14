import type { BookingRequiresClassificationPayload } from '@move/shared/domain';

export interface OperatorInboxItem extends BookingRequiresClassificationPayload {
    receivedAt: Date;
}

/**
 * Read model en memoria del inbox del operador (F19).
 * Se alimenta por subscribe al topic bookings.requires_classification.
 */
export class InMemoryOperatorInbox {
    private readonly items = new Map<string, OperatorInboxItem>();

    add(payload: BookingRequiresClassificationPayload): void {
        this.items.set(payload.bookingId, {
            ...payload,
            receivedAt: new Date(),
        });
    }

    remove(bookingId: string): void {
        this.items.delete(bookingId);
    }

    get pending(): readonly OperatorInboxItem[] {
        return Array.from(this.items.values()).sort(
            (a, b) => a.receivedAt.getTime() - b.receivedAt.getTime()
        );
    }
}