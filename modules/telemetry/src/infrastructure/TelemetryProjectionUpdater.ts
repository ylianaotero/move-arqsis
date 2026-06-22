import {
    TRANSFER_COMPLETED,
    TRANSFER_STARTED,
    TRANSFER_VEHICLE_UPSERTED,
    TRANSFER_ZONE_DELETED,
    TRANSFER_ZONE_UPSERTED,
    type TransferCompletedPayload,
    type TransferStartedPayload,
    type TransferVehicleUpsertedPayload,
    type TransferZoneDeletedPayload,
    type TransferZoneUpsertedPayload,
} from '@move/shared/domain';
import type { DomainEvent, EventSubscriber } from '@move/shared/application';

import type { TelemetryProjection } from '../application/ports/TelemetryProjection';

/** Updates the telemetry projection from transfers domain events. */
export function registerTelemetryProjectionHandlers(
    subscriber: EventSubscriber,
    projection: TelemetryProjection
): void {
    subscriber.subscribe<TransferStartedPayload>(TRANSFER_STARTED, async (event) => {
        await applyTransferStarted(projection, event);
    });
    subscriber.subscribe<TransferCompletedPayload>(TRANSFER_COMPLETED, async (event) => {
        await applyTransferCompleted(projection, event);
    });
    subscriber.subscribe<TransferVehicleUpsertedPayload>(
        TRANSFER_VEHICLE_UPSERTED,
        async (event) => {
            await applyVehicleUpserted(projection, event);
        }
    );
    subscriber.subscribe<TransferZoneUpsertedPayload>(TRANSFER_ZONE_UPSERTED, async (event) => {
        await applyZoneUpserted(projection, event);
    });
    subscriber.subscribe<TransferZoneDeletedPayload>(TRANSFER_ZONE_DELETED, async (event) => {
        await applyZoneDeleted(projection, event);
    });
}

async function applyTransferStarted(
    projection: TelemetryProjection,
    event: DomainEvent<TransferStartedPayload>
): Promise<void> {
    await projection.registerDevice(event.payload.gpsDeviceId);
    await projection.setActiveTransfer(event.payload.gpsDeviceId, {
        id: event.payload.transferId,
        vehicleId: event.payload.vehicleId,
        categoryIds: event.payload.categoryIds,
        generatesAlerts: event.payload.generatesAlerts,
    });
}

async function applyTransferCompleted(
    projection: TelemetryProjection,
    event: DomainEvent<TransferCompletedPayload>
): Promise<void> {
    await projection.clearActiveTransfer(event.payload.gpsDeviceId);
}

async function applyVehicleUpserted(
    projection: TelemetryProjection,
    event: DomainEvent<TransferVehicleUpsertedPayload>
): Promise<void> {
    await projection.registerDevice(event.payload.gpsDeviceId);
}

async function applyZoneUpserted(
    projection: TelemetryProjection,
    event: DomainEvent<TransferZoneUpsertedPayload>
): Promise<void> {
    await projection.upsertZone({
        id: event.payload.zoneId,
        type: event.payload.type,
        polygon: event.payload.polygon,
    });
}

async function applyZoneDeleted(
    projection: TelemetryProjection,
    event: DomainEvent<TransferZoneDeletedPayload>
): Promise<void> {
    await projection.deleteZone(event.payload.zoneId);
}
