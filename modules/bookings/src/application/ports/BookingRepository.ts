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
}
