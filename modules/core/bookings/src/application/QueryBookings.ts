import { collectPageValidationErrors, DEFAULT_PAGE_SIZE } from '@move/shared/application';
import { BookingNotFoundError, BookingValidationError } from '../domain/errors';
import { BookingStatus, type Booking } from '../domain/Booking';

import type {
    BookingQueryFilter,
    BookingQueryPage,
    BookingRepository,
} from './ports/BookingRepository';

export interface QueryBookingsDeps {
    repository: BookingRepository;
}

export class QueryBookings {
    constructor(private readonly deps: QueryBookingsDeps) {}

    async list(
        filter: Omit<BookingQueryFilter, 'page' | 'pageSize' | 'sortDirection'> & {
            page?: number;
            pageSize?: number;
            sortDirection?: 'asc' | 'desc';
        }
    ): Promise<BookingQueryPage> {
        const normalizedFilter = this.normalizeFilter(filter);
        this.validateFilter(normalizedFilter);
        return this.deps.repository.query(normalizedFilter);
    }

    async getById(bookingId: string): Promise<Booking> {
        const id = this.requireText(bookingId, 'bookingId');
        const booking = await this.deps.repository.findById(id);
        if (!booking) {
            throw new BookingNotFoundError();
        }

        // TODO: validate that the authenticated customer owns this booking once roles/auth exist.
        return booking;
    }

    private normalizeFilter(
        filter: Omit<BookingQueryFilter, 'page' | 'pageSize' | 'sortDirection'> & {
            page?: number;
            pageSize?: number;
            sortDirection?: 'asc' | 'desc';
        }
    ): BookingQueryFilter {
        const customerId = filter.customerId?.trim();

        return {
            ...filter,
            customerId: customerId === '' ? undefined : customerId,
            page: filter.page ?? 1,
            pageSize: filter.pageSize ?? DEFAULT_PAGE_SIZE,
            sortDirection:
                filter.sortDirection ??
                (filter.status === BookingStatus.RequiresManualClassification ? 'asc' : 'desc'),
        };
    }

    private validateFilter(filter: BookingQueryFilter): void {
        const errors: string[] = [];

        errors.push(...collectPageValidationErrors(filter.page, filter.pageSize));

        this.collectDateRangeError(errors, filter.dateFrom, filter.dateTo, 'dateFrom', 'dateTo');
        this.collectDateRangeError(
            errors,
            filter.createdFrom,
            filter.createdTo,
            'createdFrom',
            'createdTo'
        );

        if (errors.length > 0) {
            throw new BookingValidationError(errors);
        }
    }

    private collectDateRangeError(
        errors: string[],
        from: Date | undefined,
        to: Date | undefined,
        fromName: string,
        toName: string
    ): void {
        if (from !== undefined && !this.isValidDate(from)) {
            errors.push(`${fromName} must be a valid date.`);
        }
        if (to !== undefined && !this.isValidDate(to)) {
            errors.push(`${toName} must be a valid date.`);
        }
        if (this.isValidDate(from) && this.isValidDate(to) && from.getTime() > to.getTime()) {
            errors.push(`${fromName} must be before or equal to ${toName}.`);
        }
    }

    private requireText(value: string, fieldName: string): string {
        if (!value?.trim()) {
            throw new BookingValidationError([`${fieldName} is required.`]);
        }
        return value.trim();
    }

    private isValidDate(value: Date | undefined): value is Date {
        return value instanceof Date && !Number.isNaN(value.getTime());
    }
}
