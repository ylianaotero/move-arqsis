import type { ActiveTransferSummary } from './ActiveTransferLookup';
import type { ZoneSummary } from './ZoneCatalog';

/** Zone fields required for relevant situations detection only. */
export interface ProjectedZone {
    id: string;
    type: ZoneSummary['type'];
    polygon: ZoneSummary['polygon'];
}

/**
 * Local read-side projection of transfers data needed for F14–F16.
 * Updated at bootstrap (catch-up) and via RabbitMQ events thereafter.
 */
export interface TelemetryProjection {
    registerDevice(gpsDeviceId: string): Promise<void>;
    isDeviceRegistered(deviceId: string): Promise<boolean>;
    setActiveTransfer(gpsDeviceId: string, transfer: ActiveTransferSummary): Promise<void>;
    clearActiveTransfer(gpsDeviceId: string): Promise<void>;
    findActiveTransferByDeviceId(deviceId: string): Promise<ActiveTransferSummary | null>;
    upsertZone(zone: ProjectedZone): Promise<void>;
    deleteZone(zoneId: string): Promise<void>;
    listZones(): Promise<ProjectedZone[]>;
    hasZones(): Promise<boolean>;
    seedZones(zones: ProjectedZone[]): Promise<void>;
}
