import { decodeBookingCursor } from './bookingCursor';
import { BookingNotFoundError, BookingValidationError } from '../domain/errors';
import type { Booking } from '../domain/Booking';

import type {
    BookingQueryFilter,
    BookingQueryPage,
    BookingRepository,
} from './ports/BookingRepository';

export const DEFAULT_BOOKING_QUERY_LIMIT = 50;
export const MAX_BOOKING_QUERY_LIMIT = 100;

export interface QueryBookingsDeps {
    repository: BookingRepository;
}

// F7: customer-facing booking lookup, with filters scoped to a customer.
export class QueryBookings {
    constructor(private readonly deps: QueryBookingsDeps) {}

    async list(filter: Omit<BookingQueryFilter, 'limit'> & { limit?: number }): Promise<BookingQueryPage> {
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
        filter: Omit<BookingQueryFilter, 'limit'> & { limit?: number }
    ): BookingQueryFilter {
        return {
            ...filter,
            customerId: filter.customerId.trim(),
            limit: filter.limit ?? DEFAULT_BOOKING_QUERY_LIMIT,
        };
    }

    private validateFilter(filter: BookingQueryFilter): void {
        const errors: string[] = [];

        if (!filter.customerId?.trim()) {
            errors.push('customerId is required.');
        }

        if (!Number.isInteger(filter.limit) || filter.limit < 1 || filter.limit > MAX_BOOKING_QUERY_LIMIT) {
            errors.push(`limit must be an integer between 1 and ${MAX_BOOKING_QUERY_LIMIT}.`);
        }

        if (filter.cursor !== undefined) {
            try {
                decodeBookingCursor(filter.cursor);
            } catch (error) {
                const message = error instanceof Error ? error.message : 'cursor is invalid.';
                errors.push(message);
            }
        }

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
