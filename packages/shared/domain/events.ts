export const BOOKING_CREATED = 'bookings.created';

/**
 * Payload of {@link BOOKING_CREATED}. `categoryIds` are the resolved (non-null) MOVE categories of
 * the booking's goods at creation time.
 */
export interface BookingCreatedPayload {
    bookingId: string;
    customerId: string;
    companyId: string | null;
    categoryIds: string[];
}
