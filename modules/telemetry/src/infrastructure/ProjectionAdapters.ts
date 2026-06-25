import type {
    ActiveTransferLookup,
    ActiveTransferSummary,
} from '../application/ports/ActiveTransferLookup';
import type { GpsDeviceRegistry } from '../application/ports/GpsDeviceRegistry';
import type { TelemetryProjection } from '../application/ports/TelemetryProjection';
import type { ZoneCatalog, ZoneSummary } from '../application/ports/ZoneCatalog';

/** Device registration from the local projection. */
export class ProjectionGpsDeviceRegistry implements GpsDeviceRegistry {
    constructor(private readonly projection: TelemetryProjection) {}

    async isRegistered(deviceId: string): Promise<boolean> {
        return this.projection.isDeviceRegistered(deviceId);
    }
}

/** Active transfer lookup from the local projection. */
export class ProjectionActiveTransferLookup implements ActiveTransferLookup {
    constructor(private readonly projection: TelemetryProjection) {}

    async findInProgressByDeviceId(deviceId: string): Promise<ActiveTransferSummary | null> {
        return this.projection.findActiveTransferByDeviceId(deviceId);
    }
}

/** Zones from the local projection. */
export class ProjectionZoneCatalog implements ZoneCatalog {
    constructor(private readonly projection: TelemetryProjection) {}

    async listZones(): Promise<ZoneSummary[]> {
        const zones = await this.projection.listZones();
        return zones.map((zone) => ({
            id: zone.id,
            name: zone.id,
            type: zone.type,
            polygon: zone.polygon,
        }));
    }
}
