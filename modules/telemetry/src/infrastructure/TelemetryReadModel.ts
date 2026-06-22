import type { ActiveTransferSummary } from '../application/ports/ActiveTransferLookup';
import type { ZoneSummary } from '../application/ports/ZoneCatalog';

/**
 * In-memory CQRS read model for telemetry (devices, active transfers, zones).
 * Seeded once from transfers HTTP at bootstrap; kept current via RabbitMQ events.
 */
export class TelemetryReadModel {
    private readonly registeredGpsDeviceIds = new Set<string>();
    private readonly activeTransfersByGpsDeviceId = new Map<string, ActiveTransferSummary>();
    private readonly zonesById = new Map<string, ZoneSummary>();

    registerDevice(gpsDeviceId: string): void {
        this.registeredGpsDeviceIds.add(gpsDeviceId);
    }

    isDeviceRegistered(deviceId: string): boolean {
        return this.registeredGpsDeviceIds.has(deviceId);
    }

    setActiveTransfer(gpsDeviceId: string, transfer: ActiveTransferSummary): void {
        this.activeTransfersByGpsDeviceId.set(gpsDeviceId, { ...transfer });
    }

    clearActiveTransfer(gpsDeviceId: string): void {
        this.activeTransfersByGpsDeviceId.delete(gpsDeviceId);
    }

    findActiveTransferByDeviceId(deviceId: string): ActiveTransferSummary | null {
        return this.activeTransfersByGpsDeviceId.get(deviceId) ?? null;
    }

    upsertZone(zone: ZoneSummary): void {
        this.zonesById.set(zone.id, { ...zone });
    }

    deleteZone(zoneId: string): void {
        this.zonesById.delete(zoneId);
    }

    listZones(): ZoneSummary[] {
        return Array.from(this.zonesById.values());
    }

    hasZones(): boolean {
        return this.zonesById.size > 0;
    }

    seedZones(zones: ZoneSummary[]): void {
        for (const zone of zones) {
            this.upsertZone(zone);
        }
    }
}
