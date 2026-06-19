import type { QueryPage } from '@move/shared/application';

import type { Booking, BookingStatus } from '../../domain/Booking';

export interface BookingQueryFilter {
    customerId?: string;
    status?: BookingStatus;
    dateFrom?: Date;
    dateTo?: Date;
    createdFrom?: Date;
    createdTo?: Date;
    page: number;
    pageSize: number;
    /** FIFO for F19 pending queue; default desc otherwise. */
    sortDirection: 'asc' | 'desc';
}

export type BookingQueryPage = QueryPage<Booking>;

export interface BookingRepository {
    save(booking: Booking): Promise<void>;
    findById(id: string): Promise<Booking | null>;
    query(filter: BookingQueryFilter): Promise<BookingQueryPage>;
    /** Whether any booking has a good assigned to the given MOVE category (F8 integrity guard). */
    hasBookingUsingCategory(categoryId: string): Promise<boolean>;
}
