import type { Clock, EventPublisher, IdGenerator } from '@move/shared/application';
import { TELEMETRY_ALERT_RESOLVED, TELEMETRY_ALERT_TRIGGERED } from '@move/shared/domain';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';

import { AlertStatus, AlertType, type Alert } from '../domain/Alert';
import type { GpsPosition } from '../domain/GpsPosition';
import type { AlertRepository } from './ports/AlertRepository';
import type { GpsPositionRepository } from './ports/GpsPositionRepository';
import type { GpsSituationDetector, GpsSituationDetectorInput } from './ports/GpsSituationDetector';
import type { ZoneCatalog } from './ports/ZoneCatalog';

export interface DetectGpsSituationsDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    zoneCatalog: ZoneCatalog;
    gpsPositionRepository: GpsPositionRepository;
    alertRepository: AlertRepository;
    eventPublisher?: EventPublisher;
    prolongedStopMinutes: number;
    prolongedStopRadiusMeters: number;
}

/** Detect red zone entry and prolonged stop, and auto resolve when situation clears. */
export class DetectGpsSituations implements GpsSituationDetector {
    constructor(private readonly deps: DetectGpsSituationsDeps) {}

    async execute(input: GpsSituationDetectorInput): Promise<void> {
        if (!input.transfer.generatesAlerts) {
            return;
        }

        await this.detectRedZoneEntry(input);
        await this.detectProlongedStop(input);
    }

    private async detectRedZoneEntry(input: GpsSituationDetectorInput): Promise<void> {
        const zones = await this.deps.zoneCatalog.listZones();
        const redZones = zones.filter((zone) => zone.type === 'red');
        const positionPoint = point([input.position.longitude, input.position.latitude]);

        // Check if the position is inside a red zone.
        const insideRedZone = redZones.some((zone) =>
            booleanPointInPolygon(positionPoint, zone.polygon)
        );

        // Check if there is already an active alert for this transfer and type.
        const existing = await this.deps.alertRepository.findActiveByTransferAndType(
            input.transfer.id,
            AlertType.RedZoneEntry
        );

         // If the position is inside a red zone and there is no active alert, create a new alert and publish the event.
        if (insideRedZone) {
            if (existing) {
                return; 
            }

            const alert = this.buildAlert({
                transferId: input.transfer.id,
                type: AlertType.RedZoneEntry,
                description: 'Vehicle entered a red zone during transfer.',
                latitude: input.position.latitude,
                longitude: input.position.longitude,
                triggeredAt: input.position.recordedAt,
            });
            await this.deps.alertRepository.save(alert);
            await this.publishAlertTriggered(alert);
            return;
        }

        // If there is already an active alert, and the position is not inside a red zone right now, resolve the alert.
        if (existing) {
            await this.resolveAlert(existing, input.position.recordedAt);
        }
    }

    // Check if the vehicle is stopped for more than the prolonged stop minutes
    private async detectProlongedStop(input: GpsSituationDetectorInput): Promise<void> {
        // Get the positions of the vehicle in the last prolonged stop minutes.
        const windowStart = new Date(
            input.position.recordedAt.getTime() -
                this.deps.prolongedStopMinutes * 60 * 1000 
        );

        // Check if the vehicle is stopped for more than the prolonged stop minutes.
        const recentPositions = await this.deps.gpsPositionRepository.listRecentByTransfer(
            input.transfer.id,
            windowStart
        );

        const isProlongedStop =
            recentPositions.length >= 2 &&
            this.arePositionsWithinStopRadius(recentPositions);

        const existing = await this.deps.alertRepository.findActiveByTransferAndType(
            input.transfer.id,
            AlertType.ProlongedStop
        );

        // If the vehicle is stopped for more than the prolonged stop minutes and there is no active alert, create a new alert and publish the event.
        if (isProlongedStop) {
            if (existing) {
                return;
            }

            const alert = this.buildAlert({
                transferId: input.transfer.id,
                type: AlertType.ProlongedStop,
                description: `Vehicle stopped for more than ${this.deps.prolongedStopMinutes} minutes.`,
                latitude: input.position.latitude,
                longitude: input.position.longitude,
                triggeredAt: input.position.recordedAt,
            });
            await this.deps.alertRepository.save(alert);
            await this.publishAlertTriggered(alert);
            return;
        }

        // If there is already an active alert, and the vehicle is not stopped right now, resolve the alert.
        if (existing) {
            await this.resolveAlert(existing, input.position.recordedAt);
        }
    }

    private arePositionsWithinStopRadius(positions: GpsPosition[]): boolean {
        const anchor = positions[0]!;
        return positions.every(
            (entry) =>
                distanceMeters(
                    anchor.latitude,
                    anchor.longitude,
                    entry.latitude,
                    entry.longitude
                ) <= this.deps.prolongedStopRadiusMeters
        );
    }

    private async resolveAlert(alert: Alert, resolvedAt: Date): Promise<void> {
        const resolved: Alert = {
            ...alert,
            status: AlertStatus.Resolved,
            resolvedAt,
        };
        await this.deps.alertRepository.save(resolved);
        await this.publishAlertResolved(resolved);
    }

    private async publishAlertTriggered(alert: Alert): Promise<void> {
        const publisher = this.deps.eventPublisher;
        if (!publisher) {
            return;
        }

        try {
            await publisher.publish({
                topic: TELEMETRY_ALERT_TRIGGERED,
                payload: {
                    alertId: alert.id,
                    transferId: alert.transferId,
                    type: alert.type,
                    description: alert.description,
                    triggeredAt: alert.triggeredAt.toISOString(),
                },
                occurredAt: alert.createdAt,
            });
        } catch (error) {
            console.error('[telemetry] failed to publish telemetry.alert.triggered', error);
        }
    }

    private async publishAlertResolved(alert: Alert): Promise<void> {
        const publisher = this.deps.eventPublisher;
        if (!publisher || !alert.resolvedAt) {
            return;
        }

        try {
            await publisher.publish({
                topic: TELEMETRY_ALERT_RESOLVED,
                payload: {
                    alertId: alert.id,
                    transferId: alert.transferId,
                    resolvedAt: alert.resolvedAt.toISOString(),
                },
                occurredAt: alert.resolvedAt,
            });
        } catch (error) {
            console.error('[telemetry] failed to publish telemetry.alert.resolved', error);
        }
    }

    private buildAlert(params: {
        transferId: string;
        type: AlertType;
        description: string;
        latitude: number;
        longitude: number;
        triggeredAt: Date;
    }): Alert {
        const now = this.deps.clock.now();
        return {
            id: this.deps.idGenerator.next(),
            transferId: params.transferId,
            type: params.type,
            status: AlertStatus.Active,
            description: params.description,
            latitude: params.latitude,
            longitude: params.longitude,
            triggeredAt: params.triggeredAt,
            resolvedAt: null,
            createdAt: now,
        };
    }
}

function distanceMeters(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {
    const earthRadiusMeters = 6_371_000;
    const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * earthRadiusMeters * Math.asin(Math.sqrt(a));
}
