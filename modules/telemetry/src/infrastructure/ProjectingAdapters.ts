import type {
    ActiveTransferLookup,
    ActiveTransferSummary,
} from '../application/ports/ActiveTransferLookup';
import type { GpsDeviceRegistry } from '../application/ports/GpsDeviceRegistry';
import type { ZoneCatalog, ZoneSummary } from '../application/ports/ZoneCatalog';
import type { TelemetryReadModel } from './TelemetryReadModel';

export class ProjectingGpsDeviceRegistry implements GpsDeviceRegistry {
    constructor(
        private readonly readModel: TelemetryReadModel,
        private readonly fallback: GpsDeviceRegistry
    ) {}

    async isRegistered(deviceId: string): Promise<boolean> {
        if (this.readModel.isDeviceRegistered(deviceId)) {
            return true;
        }

        const registered = await this.fallback.isRegistered(deviceId);
        if (registered) {
            this.readModel.registerDevice(deviceId);
        }
        return registered;
    }
}

export class ProjectingActiveTransferLookup implements ActiveTransferLookup {
    constructor(
        private readonly readModel: TelemetryReadModel,
        private readonly fallback: ActiveTransferLookup
    ) {}

    async findInProgressByDeviceId(deviceId: string): Promise<ActiveTransferSummary | null> {
        const cached = this.readModel.findActiveTransferByDeviceId(deviceId);
        if (cached) {
            return cached;
        }

        return this.fallback.findInProgressByDeviceId(deviceId);
    }
}

export class ProjectingZoneCatalog implements ZoneCatalog {
    constructor(
        private readonly readModel: TelemetryReadModel,
        private readonly fallback: ZoneCatalog
    ) {}

    async listZones(): Promise<ZoneSummary[]> {
        if (this.readModel.hasZones()) {
            return this.readModel.listZones();
        }

        const fromRemote = await this.fallback.listZones();
        this.readModel.seedZones(fromRemote);
        return fromRemote;
    }
}
