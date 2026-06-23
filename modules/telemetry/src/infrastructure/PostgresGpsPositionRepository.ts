import type pg from 'pg';

import type { GpsPositionRepository } from '../application/ports/GpsPositionRepository';
import type { GpsPosition } from '../domain/GpsPosition';

interface GpsPositionRow {
    id: string;
    device_id: string;
    transfer_id: string | null;
    latitude: number;
    longitude: number;
    recorded_at: Date;
    received_at: Date;
}

export class PostgresGpsPositionRepository implements GpsPositionRepository {
    constructor(private readonly pool: pg.Pool) {}

    async save(position: GpsPosition): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO gps_positions (
                id, device_id, transfer_id, latitude, longitude, recorded_at, received_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            `,
            [
                position.id,
                position.deviceId,
                position.transferId,
                position.latitude,
                position.longitude,
                position.recordedAt,
                position.receivedAt,
            ]
        );
    }

    async listRecentByTransfer(
        transferId: string,
        since: Date,
        limit = 100
    ): Promise<GpsPosition[]> {
        const result = await this.pool.query<GpsPositionRow>(
            `
            SELECT
                id, device_id, transfer_id, latitude, longitude, recorded_at, received_at
            FROM gps_positions
            WHERE transfer_id = $1 AND recorded_at >= $2
            ORDER BY recorded_at ASC
            LIMIT $3
            `,
            [transferId, since, limit]
        );
        return result.rows.map(mapGpsPositionRow);
    }
}

function mapGpsPositionRow(row: GpsPositionRow): GpsPosition {
    return {
        id: row.id,
        deviceId: row.device_id,
        transferId: row.transfer_id,
        latitude: row.latitude,
        longitude: row.longitude,
        recordedAt: row.recorded_at,
        receivedAt: row.received_at,
    };
}
