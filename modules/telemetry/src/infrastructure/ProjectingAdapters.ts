import type { ActiveTransferLookup, ActiveTransferSummary } from '../application/ports/ActiveTransferLookup';
import type { VehicleRegistry, VehicleSummary } from '../application/ports/VehicleRegistry';
import type { ZoneCatalog, ZoneSummary } from '../application/ports/ZoneCatalog';
import type { CategoryRuleReader } from '../application/ports/CategoryRuleReader';
import type { TelemetryReadModel } from './TelemetryReadModel';

export class ProjectingVehicleRegistry implements VehicleRegistry {
    constructor(
        private readonly readModel: TelemetryReadModel,
        private readonly fallback: VehicleRegistry
    ) {}

    async findByGpsDeviceId(deviceId: string): Promise<VehicleSummary | null> {
        const cached = this.readModel.findVehicleByGpsDeviceId(deviceId);
        if (cached) {
            return cached;
        }

        const fromRemote = await this.fallback.findByGpsDeviceId(deviceId);
        if (fromRemote) {
            this.readModel.upsertVehicle(fromRemote);
        }
        return fromRemote;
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

interface CacheEntry {
    value: boolean;
    expiresAt: number;
}

/**
 * F8: not every monitored category generates GPS alerts.
 * Caches `generatesAlerts` from core to avoid HTTP on every GPS point.
 */
export class CachedCategoryRuleReader implements CategoryRuleReader {
    private readonly cache = new Map<string, CacheEntry>();

    constructor(
        private readonly delegate: CategoryRuleReader,
        private readonly ttlMs: number
    ) {}

    async generatesAlerts(categoryId: string): Promise<boolean> {
        const now = Date.now();
        const cached = this.cache.get(categoryId);
        if (cached && cached.expiresAt > now) {
            return cached.value;
        }

        const value = await this.delegate.generatesAlerts(categoryId);
        this.cache.set(categoryId, { value, expiresAt: now + this.ttlMs });
        return value;
    }
}
