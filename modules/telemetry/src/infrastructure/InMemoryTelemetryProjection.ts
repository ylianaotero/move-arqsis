import type { ActiveTransferSummary } from '../application/ports/ActiveTransferLookup';
import type {
    ProjectedZone,
    TelemetryProjection,
} from '../application/ports/TelemetryProjection';

/** In-memory projection for tests and local dev without postgres-telemetry. */
export class InMemoryTelemetryProjection implements TelemetryProjection {
    private readonly registeredGpsDeviceIds = new Set<string>();
    private readonly activeTransfersByGpsDeviceId = new Map<string, ActiveTransferSummary>();
    private readonly zonesById = new Map<string, ProjectedZone>();

    async registerDevice(gpsDeviceId: string): Promise<void> {
        this.registeredGpsDeviceIds.add(gpsDeviceId);
    }

    async isDeviceRegistered(deviceId: string): Promise<boolean> {
        return this.registeredGpsDeviceIds.has(deviceId);
    }

    async setActiveTransfer(gpsDeviceId: string, transfer: ActiveTransferSummary): Promise<void> {
        this.activeTransfersByGpsDeviceId.set(gpsDeviceId, { ...transfer });
    }

    async clearActiveTransfer(gpsDeviceId: string): Promise<void> {
        this.activeTransfersByGpsDeviceId.delete(gpsDeviceId);
    }

    async findActiveTransferByDeviceId(deviceId: string): Promise<ActiveTransferSummary | null> {
        return this.activeTransfersByGpsDeviceId.get(deviceId) ?? null;
    }

    async upsertZone(zone: ProjectedZone): Promise<void> {
        this.zonesById.set(zone.id, { ...zone });
    }

    async deleteZone(zoneId: string): Promise<void> {
        this.zonesById.delete(zoneId);
    }

    async listZones(): Promise<ProjectedZone[]> {
        return Array.from(this.zonesById.values());
    }

    async hasZones(): Promise<boolean> {
        return this.zonesById.size > 0;
    }

    async seedZones(zones: ProjectedZone[]): Promise<void> {
        for (const zone of zones) {
            await this.upsertZone(zone);
        }
    }
}
