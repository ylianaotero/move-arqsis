export const BOOKING_CREATED = 'bookings.created';
export const BOOKING_REQUIRES_CLASSIFICATION = 'bookings.requires_classification';
export const BOOKING_REJECTED = 'bookings.rejected';
export const TRANSFER_ASSIGNED = 'transfers.assigned';
export const TRANSFER_STARTED = 'transfers.started';
export const TRANSFER_COMPLETED = 'transfers.completed';
export const TRANSFER_VEHICLE_UPSERTED = 'transfers.vehicle.upserted';
export const TRANSFER_ZONE_UPSERTED = 'transfers.zone.upserted';
export const TRANSFER_ZONE_DELETED = 'transfers.zone.deleted';
export const TELEMETRY_ALERT_TRIGGERED = 'telemetry.alert.triggered';
export const TELEMETRY_ALERT_RESOLVED = 'telemetry.alert.resolved';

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
    generatesAlerts: boolean;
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

export interface TransferStartedPayload {
    transferId: string;
    vehicleId: string;
    driverId: string;
    gpsDeviceId: string;
    categoryIds: string[];
    generatesAlerts: boolean;
    startedAt: string;
}

export interface TransferCompletedPayload {
    transferId: string;
    vehicleId: string;
    gpsDeviceId: string;
    completedAt: string;
}

export interface TransferVehicleUpsertedPayload {
    vehicleId: string;
    gpsDeviceId: string;
}

export interface TransferZoneUpsertedPayload {
    zoneId: string;
    name: string;
    type: 'red' | 'preferential';
    polygon: {
        type: 'Polygon';
        coordinates: number[][][];
    };
}

export interface TransferZoneDeletedPayload {
    zoneId: string;
}

/** Active alert created for a transfer. */
export interface TelemetryAlertTriggeredPayload {
    alertId: string;
    transferId: string;
    type: string;
    description: string;
    triggeredAt: string;
}

/** Alert resolved. */
export interface TelemetryAlertResolvedPayload {
    alertId: string;
    transferId: string;
    resolvedAt: string;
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
