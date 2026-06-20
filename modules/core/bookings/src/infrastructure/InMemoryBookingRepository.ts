import type { BookingQueryFilter, BookingQueryPage, BookingRepository } from '../application/ports/BookingRepository';
import { toBookingListItem } from '../application/ports/BookingListItem';
import {
    buildQueryPage,
    compareByCreatedAtAsc,
    compareByCreatedAtDesc,
    slicePage,
} from '@move/shared/application';
import type { Booking } from '../domain/Booking';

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
        const compare =
            filter.sortDirection === 'asc' ? compareByCreatedAtAsc : compareByCreatedAtDesc;

        const bookingsFiltered = Array.from(this.bookings.values())
            .filter((booking) => this.matchesFilter(booking, filter))
            .sort(compare)
            .map(toBookingListItem);

        return buildQueryPage(
            slicePage(bookingsFiltered, filter.page, filter.pageSize),
            filter.page,
            filter.pageSize,
            bookingsFiltered.length
        );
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
        const matchesCustomerId =
            filter.customerId === undefined || booking.customerId === filter.customerId;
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
