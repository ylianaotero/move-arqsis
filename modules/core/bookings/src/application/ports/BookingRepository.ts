import type { Booking, BookingStatus } from '../../domain/Booking';

export interface BookingQueryFilter {
    customerId: string;
    status?: BookingStatus;
    dateFrom?: Date;
    dateTo?: Date;
    createdFrom?: Date;
    createdTo?: Date;
    /** Page size (1–100). Callers should default to 50 when omitted. */
    limit: number;
    /** Opaque keyset cursor from a previous page (`createdAt` + `id`). */
    cursor?: string;
}

export interface BookingQueryPage {
    items: Booking[];
    nextCursor: string | null;
}

export interface BookingRepository {
    save(booking: Booking): Promise<void>;
    findById(id: string): Promise<Booking | null>;
    query(filter: BookingQueryFilter): Promise<BookingQueryPage>;
    /** F19 operator queue — all bookings in the given status (no customer scope). */
    findByStatus(status: BookingStatus): Promise<Booking[]>;
    /** Whether any booking has a good assigned to the given MOVE category (F8 integrity guard). */
    hasBookingUsingCategory(categoryId: string): Promise<boolean>;
}
