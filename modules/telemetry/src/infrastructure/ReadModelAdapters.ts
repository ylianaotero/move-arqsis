import type {
    ActiveTransferLookup,
    ActiveTransferSummary,
} from '../application/ports/ActiveTransferLookup';
import type { GpsDeviceRegistry } from '../application/ports/GpsDeviceRegistry';
import type { ZoneCatalog, ZoneSummary } from '../application/ports/ZoneCatalog';
import type { TelemetryReadModel } from './TelemetryReadModel';

/** Device registration from the local projection (no runtime HTTP). */
export class ReadModelGpsDeviceRegistry implements GpsDeviceRegistry {
    constructor(private readonly readModel: TelemetryReadModel) {}

    async isRegistered(deviceId: string): Promise<boolean> {
        return this.readModel.isDeviceRegistered(deviceId);
    }
}

/** F14/F15: active transfer lookup from the local projection (no runtime HTTP). */
export class ReadModelActiveTransferLookup implements ActiveTransferLookup {
    constructor(private readonly readModel: TelemetryReadModel) {}

    async findInProgressByDeviceId(deviceId: string): Promise<ActiveTransferSummary | null> {
        return this.readModel.findActiveTransferByDeviceId(deviceId);
    }
}

/** F15: zones from the local projection (no runtime HTTP). */
export class ReadModelZoneCatalog implements ZoneCatalog {
    constructor(private readonly readModel: TelemetryReadModel) {}

    async listZones(): Promise<ZoneSummary[]> {
        return this.readModel.listZones();
    }
}
