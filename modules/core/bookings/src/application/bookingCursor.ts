import type { Booking } from '../domain/Booking';

import type { BookingQueryPage } from './ports/BookingRepository';

const CURSOR_SEPARATOR = '|';

export function encodeBookingCursor(booking: Pick<Booking, 'createdAt' | 'id'>): string {
    return Buffer.from(`${booking.createdAt.toISOString()}${CURSOR_SEPARATOR}${booking.id}`).toString(
        'base64url'
    );
}

export function decodeBookingCursor(cursor: string): { createdAt: Date; id: string } {
    let decoded: string;
    try {
        decoded = Buffer.from(cursor, 'base64url').toString('utf8');
    } catch {
        throw new Error('cursor is not valid base64url.');
    }

    const separatorIndex = decoded.lastIndexOf(CURSOR_SEPARATOR);
    if (separatorIndex <= 0) {
        throw new Error('cursor has an invalid format.');
    }

    const createdAtRaw = decoded.slice(0, separatorIndex);
    const id = decoded.slice(separatorIndex + 1);
    if (!id) {
        throw new Error('cursor is missing booking id.');
    }

    const createdAt = new Date(createdAtRaw);
    if (Number.isNaN(createdAt.getTime())) {
        throw new Error('cursor has an invalid createdAt.');
    }

    return { createdAt, id };
}

export function isBeforeBookingCursor(
    booking: Pick<Booking, 'createdAt' | 'id'>,
    cursor: { createdAt: Date; id: string }
): boolean {
    const bookingTime = booking.createdAt.getTime();
    const cursorTime = cursor.createdAt.getTime();

    if (bookingTime !== cursorTime) {
        return bookingTime < cursorTime;
    }

    return booking.id < cursor.id;
}

export function compareBookingsByCreatedAtDesc(
    left: Pick<Booking, 'createdAt' | 'id'>,
    right: Pick<Booking, 'createdAt' | 'id'>
): number {
    const byCreatedAt = right.createdAt.getTime() - left.createdAt.getTime();
    if (byCreatedAt !== 0) {
        return byCreatedAt;
    }

    return right.id.localeCompare(left.id);
}

export function paginateBookings(items: Booking[], limit: number): BookingQueryPage {
    const hasMore = items.length > limit;
    const pageItems = hasMore ? items.slice(0, limit) : items;
    const lastItem = pageItems.at(-1);

    return {
        items: pageItems,
        nextCursor: hasMore && lastItem !== undefined ? encodeBookingCursor(lastItem) : null,
    };
}
