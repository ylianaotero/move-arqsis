import type { Booking, BookingStatus } from '../../domain/Booking';

export interface BookingQueryFilter {
    customerId: string;
    status?: BookingStatus;
    dateFrom?: Date;
    dateTo?: Date;
    createdFrom?: Date;
    createdTo?: Date;
}

export interface BookingRepository {
    save(booking: Booking): Promise<void>;
    findById(id: string): Promise<Booking | null>;
    query(filter: BookingQueryFilter): Promise<Booking[]>;
    /** F19 operator queue — all bookings in the given status (no customer scope). */
    findByStatus(status: BookingStatus): Promise<Booking[]>;
    /** Whether any booking has a good assigned to the given MOVE category (F8 integrity guard). */
    hasBookingUsingCategory(categoryId: string): Promise<boolean>;
}
