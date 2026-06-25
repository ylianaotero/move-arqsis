import type {
    ActiveTransferLookup,
    ActiveTransferSummary,
} from '../../src/application/ports/ActiveTransferLookup';
import type { GpsDeviceRegistry } from '../../src/application/ports/GpsDeviceRegistry';
import type { ZoneCatalog, ZoneSummary } from '../../src/application/ports/ZoneCatalog';

export class StubGpsDeviceRegistry implements GpsDeviceRegistry {
    constructor(private readonly deviceIds: string[] = []) {}

    async isRegistered(deviceId: string): Promise<boolean> {
        return this.deviceIds.includes(deviceId);
    }
}

export class StubActiveTransferLookup implements ActiveTransferLookup {
    constructor(private readonly transfers: ActiveTransferSummary[] = []) {}

    async findInProgressByDeviceId(deviceId: string): Promise<ActiveTransferSummary | null> {
        void deviceId;
        return this.transfers[0] ?? null;
    }
}

export class StubZoneCatalog implements ZoneCatalog {
    constructor(private readonly zones: ZoneSummary[] = []) {}

    async listZones(): Promise<ZoneSummary[]> {
        return this.zones;
    }
}

export function redZonePolygon(
    west: number,
    south: number,
    east: number,
    north: number
): ZoneSummary['polygon'] {
    return {
        type: 'Polygon',
        coordinates: [
            [
                [west, south],
                [east, south],
                [east, north],
                [west, north],
                [west, south],
            ],
        ],
    };
}
