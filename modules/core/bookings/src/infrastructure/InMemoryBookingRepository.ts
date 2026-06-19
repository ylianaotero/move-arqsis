import type { BookingQueryFilter, BookingQueryPage, BookingRepository } from '../application/ports/BookingRepository';
import {
    compareBookingsByCreatedAtDesc,
    decodeBookingCursor,
    isBeforeBookingCursor,
    paginateBookings,
} from '../application/bookingCursor';
import { BookingStatus, type Booking } from '../domain/Booking';

// In-memory implementation of the booking repository, for tests and initial development.
export class InMemoryBookingRepository implements BookingRepository {
    private readonly bookings = new Map<string, Booking>();

    async save(booking: Booking): Promise<void> {
        this.bookings.set(booking.id, booking);
    }

    async findById(id: string): Promise<Booking | null> {
        return this.bookings.get(id) ?? null;
    }

    async query(filter: BookingQueryFilter): Promise<BookingQueryPage> {
        const cursor = filter.cursor === undefined ? undefined : decodeBookingCursor(filter.cursor);
        const bookings = Array.from(this.bookings.values());

        const bookingsFiltered = bookings
            .filter((booking) => this.matchesFilter(booking, filter))
            .filter((booking) => cursor === undefined || isBeforeBookingCursor(booking, cursor))
            .sort(compareBookingsByCreatedAtDesc);

        return paginateBookings(bookingsFiltered.slice(0, filter.limit + 1), filter.limit);
    }

    async findByStatus(status: BookingStatus): Promise<Booking[]> {
        return Array.from(this.bookings.values())
            .filter((booking) => booking.status === status)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    }

    async hasBookingUsingCategory(categoryId: string): Promise<boolean> {
        for (const booking of this.bookings.values()) {
            if (booking.goods.some((good) => good.categoryId === categoryId)) {
                return true;
            }
        }
        return false;
    }

    private matchesFilter(booking: Booking, filter: BookingQueryFilter): boolean {
        const matchesCustomerId = booking.customerId === filter.customerId;
        const matchesStatus = filter.status === undefined || booking.status === filter.status;
        const matchesDate = this.isWithinRange(booking.date, filter.dateFrom, filter.dateTo);
        const matchesCreatedAt = this.isWithinRange(booking.createdAt, filter.createdFrom, filter.createdTo);

        return matchesCustomerId && matchesStatus && matchesDate && matchesCreatedAt;
    }

    private isWithinRange(value: Date, from?: Date, to?: Date): boolean {
        const timestamp = value.getTime();

        const isAfterFrom = from === undefined || timestamp >= from.getTime();
        const isBeforeTo = to === undefined || timestamp <= to.getTime();

        return isAfterFrom && isBeforeTo;
    }
}
