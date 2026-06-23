import type pg from 'pg';

import type { ZoneRepository } from '../application/ports/ZoneRepository';
import { ZoneType, type GeoJsonPolygon, type Zone } from '../domain/Zone';

interface ZoneRow {
    id: string;
    name: string;
    type: string;
    polygon: GeoJsonPolygon;
    created_at: Date;
    updated_at: Date;
}

export class PostgresZoneRepository implements ZoneRepository {
    constructor(private readonly pool: pg.Pool) {}

    async list(): Promise<Zone[]> {
        const result = await this.pool.query<ZoneRow>(
            `
            SELECT id, name, type, polygon, created_at, updated_at
            FROM zones
            ORDER BY created_at DESC
            `
        );
        return result.rows.map(mapZoneRow);
    }

    async findById(id: string): Promise<Zone | null> {
        const result = await this.pool.query<ZoneRow>(
            `
            SELECT id, name, type, polygon, created_at, updated_at
            FROM zones
            WHERE id = $1
            `,
            [id]
        );
        const row = result.rows[0];
        return row ? mapZoneRow(row) : null;
    }

    async save(zone: Zone): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO zones (id, name, type, polygon, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (id) DO UPDATE SET
                name = EXCLUDED.name,
                type = EXCLUDED.type,
                polygon = EXCLUDED.polygon,
                updated_at = EXCLUDED.updated_at
            `,
            [
                zone.id,
                zone.name,
                zone.type,
                JSON.stringify(zone.polygon),
                zone.createdAt,
                zone.updatedAt,
            ]
        );
    }

    async delete(id: string): Promise<boolean> {
        const result = await this.pool.query('DELETE FROM zones WHERE id = $1', [id]);
        return (result.rowCount ?? 0) > 0;
    }
}

function mapZoneRow(row: ZoneRow): Zone {
    return {
        id: row.id,
        name: row.name,
        type: row.type as ZoneType,
        polygon: row.polygon,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
