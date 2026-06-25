import type { QueryPage } from '@move/shared/application';

import type { BookingStatus } from '../../domain/Booking';

import type { Booking } from '../../domain/Booking';

import type { BookingListItem } from './BookingListItem';

export type { BookingListItem } from './BookingListItem';
export { toBookingListItem } from './BookingListItem';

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

export type BookingQueryPage = QueryPage<BookingListItem>;

export interface BookingRepository {
    save(booking: Booking): Promise<void>;
    findById(id: string): Promise<Booking | null>;
    query(filter: BookingQueryFilter): Promise<BookingQueryPage>;
    /** Whether any booking has a good assigned to the given MOVE category (F8 integrity guard). */
    hasBookingUsingCategory(categoryId: string): Promise<boolean>;
}
