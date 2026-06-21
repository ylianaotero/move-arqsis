export const BOOKING_CREATED = 'bookings.created';
export const BOOKING_REQUIRES_CLASSIFICATION = 'bookings.requires_classification';
export const BOOKING_REJECTED = 'bookings.rejected';
export const TRANSFER_ASSIGNED = 'transfers.assigned';

export interface BookingCreatedGoodPayload {
    description: string;
    size?: number;
    categoryId: string;
}

/**
 * Payload of {@link BOOKING_CREATED}. `categoryIds` are the resolved (non-null) MOVE categories of
 * the booking's goods at creation time. Schedule and goods snapshot support F12 validation in transfers
 * without cross-service table reads.
 */
export interface BookingCreatedPayload {
    bookingId: string;
    customerId: string;
    companyId: string | null;
    categoryIds: string[];
    date: string;
    origin: string;
    destination: string;
    goods: BookingCreatedGoodPayload[];
}

export interface TransferAssignedPayload {
    transferId: string;
    bookingId: string;
    vehicleId: string;
    driverId: string;
    scheduledAt: string;
    assignedAt: string;
}

export interface BookingRequiresClassificationPayload {
    bookingId: string;
    customerId: string;
    companyId: string | null;
    goods: Array<{ description: string; categoryId: null }>;
    origin: string;
    destination: string;
    date: string; // ISO
}

export interface BookingRejectedPayload {
    bookingId: string;
    customerId: string;
    companyId: string | null;
    origin: string;
    destination: string;
    date: string; // ISO
}
