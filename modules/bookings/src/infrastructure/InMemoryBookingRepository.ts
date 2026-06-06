import type { BookingRepository } from '../application/ports/BookingRepository';
import type { Booking } from '../domain/Booking';

/**
 * In-memory repository. Enough for tests, demos and development; it can later be replaced
 * by a database-backed implementation without touching the use case.
 */
export class InMemoryBookingRepository implements BookingRepository {
    private readonly bookings = new Map<string, Booking>();

    async save(booking: Booking): Promise<void> {
        this.bookings.set(booking.id, booking);
    }

    async findById(id: string): Promise<Booking | null> {
        return this.bookings.get(id) ?? null;
    }

    async existsByCategoryId(categoryId: string): Promise<boolean> {
        for (const booking of this.bookings.values()) {
            if (booking.inferredCategoryId === categoryId) {
                return true;
            }
            if (booking.goods.some((good) => good.categoryId === categoryId)) {
                return true;
            }
        }
        return false;
    }
}
