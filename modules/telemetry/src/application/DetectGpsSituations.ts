import type { Clock, IdGenerator } from '@move/shared/application';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';

import { AlertStatus, AlertType, type Alert } from '../domain/Alert';
import type { GpsPosition } from '../domain/GpsPosition';
import type { ActiveTransferSummary } from './ports/ActiveTransferLookup';
import type { AlertRepository } from './ports/AlertRepository';
import type { CategoryRuleReader } from './ports/CategoryRuleReader';
import type { GpsPositionRepository } from './ports/GpsPositionRepository';
import type { ZoneCatalog } from './ports/ZoneCatalog';

export interface DetectGpsSituationsDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    zoneCatalog: ZoneCatalog;
    gpsPositionRepository: GpsPositionRepository;
    alertRepository: AlertRepository;
    categoryRuleReader: CategoryRuleReader;
    prolongedStopMinutes: number;
    prolongedStopRadiusMeters: number;
}

export interface DetectGpsSituationsInput {
    position: GpsPosition;
    transfer: ActiveTransferSummary;
}

/** Detect red-zone entry and prolonged stop, and persist active alerts. */
export class DetectGpsSituations {
    constructor(private readonly deps: DetectGpsSituationsDeps) {}

    async execute(input: DetectGpsSituationsInput): Promise<void> {
        const generatesAlerts = await this.transferGeneratesAlerts(input.transfer);
        if (!generatesAlerts) {
            return;
        }

        await this.detectRedZoneEntry(input);
        await this.detectProlongedStop(input);
    }

    private async transferGeneratesAlerts(transfer: ActiveTransferSummary): Promise<boolean> {
        for (const categoryId of transfer.categoryIds) {
            if (await this.deps.categoryRuleReader.generatesAlerts(categoryId)) {
                return true;
            }
        }
        return false;
    }

    private async detectRedZoneEntry(input: DetectGpsSituationsInput): Promise<void> {
        const zones = await this.deps.zoneCatalog.listZones();
        const redZones = zones.filter((zone) => zone.type === 'red');
        const positionPoint = point([input.position.longitude, input.position.latitude]);

        // Check if the position is inside a red zone.
        const insideRedZone = redZones.some((zone) =>
            booleanPointInPolygon(positionPoint, zone.polygon)
        );
        if (!insideRedZone) {
            return;
        }

        const existing = await this.deps.alertRepository.findActiveByTransferAndType(
            input.transfer.id,
            AlertType.RedZoneEntry
        );
        if (existing) {
            return;
        }

        await this.deps.alertRepository.save(
            this.buildAlert({
                transferId: input.transfer.id,
                type: AlertType.RedZoneEntry,
                description: 'Vehicle entered a red zone during transfer.',
                latitude: input.position.latitude,
                longitude: input.position.longitude,
                triggeredAt: input.position.recordedAt,
            })
        );
    }

    private async detectProlongedStop(input: DetectGpsSituationsInput): Promise<void> {
        const windowStart = new Date(
            input.position.recordedAt.getTime() -
                this.deps.prolongedStopMinutes * 60 * 1000
        );
        const recentPositions = await this.deps.gpsPositionRepository.listRecentByTransfer(
            input.transfer.id,
            windowStart
        );

        if (recentPositions.length < 2) {
            return;
        }

        // Check if all positions are within the prolonged stop radius.
        const anchor = recentPositions[0]!;
        const allWithinRadius = recentPositions.every((entry) =>
            distanceMeters(anchor.latitude, anchor.longitude, entry.latitude, entry.longitude) <=
            this.deps.prolongedStopRadiusMeters
        );
        if (!allWithinRadius) {
            return;
        }

        // Check if there is already an active alert for this transfer and type.
        const existing = await this.deps.alertRepository.findActiveByTransferAndType(
            input.transfer.id,
            AlertType.ProlongedStop
        );
        if (existing) {
            return;
        }

        await this.deps.alertRepository.save(
            this.buildAlert({
                transferId: input.transfer.id,
                type: AlertType.ProlongedStop,
                description: `Vehicle stopped for more than ${this.deps.prolongedStopMinutes} minutes.`,
                latitude: input.position.latitude,
                longitude: input.position.longitude,
                triggeredAt: input.position.recordedAt,
            })
        );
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
