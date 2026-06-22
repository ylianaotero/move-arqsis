import type { DomainEvent, EventSubscriber } from '@move/shared/application';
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

import type { TelemetryReadModel } from './TelemetryReadModel';

/** Updates the telemetry read model from transfers domain events. */
export function registerTelemetryProjectionHandlers(
    subscriber: EventSubscriber,
    readModel: TelemetryReadModel
): void {
    subscriber.subscribe<TransferStartedPayload>(TRANSFER_STARTED, async (event) => {
        applyTransferStarted(readModel, event);
    });
    subscriber.subscribe<TransferCompletedPayload>(TRANSFER_COMPLETED, async (event) => {
        applyTransferCompleted(readModel, event);
    });
    subscriber.subscribe<TransferVehicleUpsertedPayload>(
        TRANSFER_VEHICLE_UPSERTED,
        async (event) => {
            applyVehicleUpserted(readModel, event);
        }
    );
    subscriber.subscribe<TransferZoneUpsertedPayload>(TRANSFER_ZONE_UPSERTED, async (event) => {
        applyZoneUpserted(readModel, event);
    });
    subscriber.subscribe<TransferZoneDeletedPayload>(TRANSFER_ZONE_DELETED, async (event) => {
        applyZoneDeleted(readModel, event);
    });
}

function applyTransferStarted(
    readModel: TelemetryReadModel,
    event: DomainEvent<TransferStartedPayload>
): void {
    readModel.setActiveTransfer(event.payload.gpsDeviceId, {
        id: event.payload.transferId,
        vehicleId: event.payload.vehicleId,
        categoryIds: event.payload.categoryIds,
    });
    readModel.upsertVehicle({
        id: event.payload.vehicleId,
        gpsDeviceId: event.payload.gpsDeviceId,
    });
}

function applyTransferCompleted(
    readModel: TelemetryReadModel,
    event: DomainEvent<TransferCompletedPayload>
): void {
    readModel.clearActiveTransfer(event.payload.gpsDeviceId);
}

function applyVehicleUpserted(
    readModel: TelemetryReadModel,
    event: DomainEvent<TransferVehicleUpsertedPayload>
): void {
    readModel.upsertVehicle({
        id: event.payload.vehicleId,
        gpsDeviceId: event.payload.gpsDeviceId,
    });
}

function applyZoneUpserted(
    readModel: TelemetryReadModel,
    event: DomainEvent<TransferZoneUpsertedPayload>
): void {
    readModel.upsertZone({
        id: event.payload.zoneId,
        name: event.payload.name,
        type: event.payload.type,
        polygon: event.payload.polygon,
    });
}

function applyZoneDeleted(
    readModel: TelemetryReadModel,
    event: DomainEvent<TransferZoneDeletedPayload>
): void {
    readModel.deleteZone(event.payload.zoneId);
}
