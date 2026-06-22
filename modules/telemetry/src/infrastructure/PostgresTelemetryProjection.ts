import type pg from 'pg';

import type { ActiveTransferSummary } from '../application/ports/ActiveTransferLookup';
import type {
    ProjectedZone,
    TelemetryProjection,
} from '../application/ports/TelemetryProjection';

interface ActiveTransferRow {
    transfer_id: string;
    vehicle_id: string;
    category_ids: string[];
    generates_alerts: boolean;
}

interface ZoneRow {
    zone_id: string;
    zone_type: ProjectedZone['type'];
    polygon: ProjectedZone['polygon'];
}

/** Durable minimal projection in postgres-telemetry (CQRS read model). */
export class PostgresTelemetryProjection implements TelemetryProjection {
    constructor(private readonly pool: pg.Pool) {}

    async registerDevice(gpsDeviceId: string): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO projected_gps_devices (gps_device_id)
            VALUES ($1)
            ON CONFLICT (gps_device_id) DO NOTHING
            `,
            [gpsDeviceId]
        );
    }

    async isDeviceRegistered(deviceId: string): Promise<boolean> {
        const result = await this.pool.query<{ exists: boolean }>(
            `
            SELECT EXISTS (
                SELECT 1 FROM projected_gps_devices WHERE gps_device_id = $1
            ) AS exists
            `,
            [deviceId]
        );
        return result.rows[0]?.exists ?? false;
    }

    async setActiveTransfer(
        gpsDeviceId: string,
        transfer: ActiveTransferSummary
    ): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO projected_active_transfers (
                gps_device_id, transfer_id, vehicle_id, category_ids, generates_alerts
            )
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (gps_device_id) DO UPDATE SET
                transfer_id = EXCLUDED.transfer_id,
                vehicle_id = EXCLUDED.vehicle_id,
                category_ids = EXCLUDED.category_ids,
                generates_alerts = EXCLUDED.generates_alerts
            `,
            [
                gpsDeviceId,
                transfer.id,
                transfer.vehicleId,
                transfer.categoryIds,
                transfer.generatesAlerts,
            ]
        );
    }

    async clearActiveTransfer(gpsDeviceId: string): Promise<void> {
        await this.pool.query(`DELETE FROM projected_active_transfers WHERE gps_device_id = $1`, [
            gpsDeviceId,
        ]);
    }

    async findActiveTransferByDeviceId(
        deviceId: string
    ): Promise<ActiveTransferSummary | null> {
        const result = await this.pool.query<ActiveTransferRow>(
            `
            SELECT transfer_id, vehicle_id, category_ids, generates_alerts
            FROM projected_active_transfers
            WHERE gps_device_id = $1
            `,
            [deviceId]
        );

        const row = result.rows[0];
        if (!row) {
            return null;
        }

        return {
            id: row.transfer_id,
            vehicleId: row.vehicle_id,
            categoryIds: row.category_ids,
            generatesAlerts: row.generates_alerts,
        };
    }

    async upsertZone(zone: ProjectedZone): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO projected_zones (zone_id, zone_type, polygon)
            VALUES ($1, $2, $3)
            ON CONFLICT (zone_id) DO UPDATE SET
                zone_type = EXCLUDED.zone_type,
                polygon = EXCLUDED.polygon
            `,
            [zone.id, zone.type, JSON.stringify(zone.polygon)]
        );
    }

    async deleteZone(zoneId: string): Promise<void> {
        await this.pool.query(`DELETE FROM projected_zones WHERE zone_id = $1`, [zoneId]);
    }

    async listZones(): Promise<ProjectedZone[]> {
        const result = await this.pool.query<ZoneRow>(
            `SELECT zone_id, zone_type, polygon FROM projected_zones`
        );
        return result.rows.map(mapZoneRow);
    }

    async hasZones(): Promise<boolean> {
        const result = await this.pool.query<{ exists: boolean }>(
            `SELECT EXISTS (SELECT 1 FROM projected_zones) AS exists`
        );
        return result.rows[0]?.exists ?? false;
    }

    async seedZones(zones: ProjectedZone[]): Promise<void> {
        for (const zone of zones) {
            await this.upsertZone(zone);
        }
    }
}

function mapZoneRow(row: ZoneRow): ProjectedZone {
    const polygon =
        typeof row.polygon === 'string' ? (JSON.parse(row.polygon) as ProjectedZone['polygon']) : row.polygon;

    return {
        id: row.zone_id,
        type: row.zone_type,
        polygon,
    };
}
