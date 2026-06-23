import {
    TELEMETRY_ALERT_RESOLVED,
    TELEMETRY_ALERT_TRIGGERED,
    TRANSFER_COMPLETED,
    type TelemetryAlertResolvedPayload,
    type TelemetryAlertTriggeredPayload,
    type TransferCompletedPayload,
} from '@move/shared/domain';
import type { DomainEvent, EventSubscriber } from '@move/shared/application';

import type { ActiveAlertsProjection } from '../application/ports/ActiveAlertsProjection';

/** Updates the active alerts projection from telemetry and transfer lifecycle events. */
export function registerActiveAlertsProjectionHandlers(
    subscriber: EventSubscriber,
    projection: ActiveAlertsProjection
): void {
    subscriber.subscribe<TelemetryAlertTriggeredPayload>(
        TELEMETRY_ALERT_TRIGGERED,
        async (event) => {
            await applyAlertTriggered(projection, event);
        }
    );
    subscriber.subscribe<TelemetryAlertResolvedPayload>(TELEMETRY_ALERT_RESOLVED, async (event) => {
        await applyAlertResolved(projection, event);
    });
    subscriber.subscribe<TransferCompletedPayload>(TRANSFER_COMPLETED, async (event) => {
        await projection.clearAlertsForTransfer(event.payload.transferId);
    });
}

async function applyAlertTriggered(
    projection: ActiveAlertsProjection,
    event: DomainEvent<TelemetryAlertTriggeredPayload>
): Promise<void> {
    await projection.upsertActiveAlert({
        id: event.payload.alertId,
        transferId: event.payload.transferId,
        type: event.payload.type,
        description: event.payload.description,
        triggeredAt: new Date(event.payload.triggeredAt),
    });
}

async function applyAlertResolved(
    projection: ActiveAlertsProjection,
    event: DomainEvent<TelemetryAlertResolvedPayload>
): Promise<void> {
    await projection.removeActiveAlert(event.payload.alertId);
}
