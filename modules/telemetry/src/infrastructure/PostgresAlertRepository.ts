import type pg from 'pg';

import type { AlertRepository, AlertListFilters } from '../application/ports/AlertRepository';
import { AlertStatus, AlertType, type Alert } from '../domain/Alert';

interface AlertRow {
    id: string;
    transfer_id: string;
    type: string;
    status: string;
    description: string;
    latitude: number | null;
    longitude: number | null;
    triggered_at: Date;
    resolved_at: Date | null;
    created_at: Date;
}

export class PostgresAlertRepository implements AlertRepository {
    constructor(private readonly pool: pg.Pool) {}

    async save(alert: Alert): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO alerts (
                id, transfer_id, type, status, description,
                latitude, longitude, triggered_at, resolved_at, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (id) DO UPDATE SET
                transfer_id = EXCLUDED.transfer_id,
                type = EXCLUDED.type,
                status = EXCLUDED.status,
                description = EXCLUDED.description,
                latitude = EXCLUDED.latitude,
                longitude = EXCLUDED.longitude,
                triggered_at = EXCLUDED.triggered_at,
                resolved_at = EXCLUDED.resolved_at,
                created_at = EXCLUDED.created_at
            `,
            [
                alert.id,
                alert.transferId,
                alert.type,
                alert.status,
                alert.description,
                alert.latitude,
                alert.longitude,
                alert.triggeredAt,
                alert.resolvedAt,
                alert.createdAt,
            ]
        );
    }

    async list(filters: AlertListFilters): Promise<Alert[]> {
        const conditions: string[] = [];
        const values: unknown[] = [];

        if (filters.transferId) {
            values.push(filters.transferId);
            conditions.push(`transfer_id = $${values.length}`);
        }
        if (filters.status) {
            values.push(filters.status);
            conditions.push(`status = $${values.length}`);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const result = await this.pool.query<AlertRow>(
            `
            SELECT
                id, transfer_id, type, status, description,
                latitude, longitude, triggered_at, resolved_at, created_at
            FROM alerts
            ${whereClause}
            ORDER BY triggered_at DESC
            `,
            values
        );

        return result.rows.map(mapAlertRow);
    }

    async findActiveByTransferAndType(
        transferId: string,
        type: AlertType
    ): Promise<Alert | null> {
        const result = await this.pool.query<AlertRow>(
            `
            SELECT
                id, transfer_id, type, status, description,
                latitude, longitude, triggered_at, resolved_at, created_at
            FROM alerts
            WHERE transfer_id = $1 AND type = $2 AND status = $3
            LIMIT 1
            `,
            [transferId, type, AlertStatus.Active]
        );
        const row = result.rows[0];
        return row ? mapAlertRow(row) : null;
    }
}

function mapAlertRow(row: AlertRow): Alert {
    return {
        id: row.id,
        transferId: row.transfer_id,
        type: row.type as AlertType,
        status: row.status as AlertStatus,
        description: row.description,
        latitude: row.latitude,
        longitude: row.longitude,
        triggeredAt: row.triggered_at,
        resolvedAt: row.resolved_at,
        createdAt: row.created_at,
    };
}
