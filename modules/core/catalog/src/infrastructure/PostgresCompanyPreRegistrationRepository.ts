import type pg from 'pg';

import type { CompanyPreRegistration, PreRegisteredGood } from '../domain/CompanyPreRegistration';
import type { CompanyPreRegistrationRepository } from '../application/contracts/CompanyPreRegistrationRepository';

interface PreRegisteredGoodRow {
    id: string;
    user_id: string;
    description: string;
    category_id: string;
    value: string | null;
    size: string | null;
    origin: string | null;
    destination: string | null;
    created_at: Date;
    updated_at: Date;
}

export class PostgresCompanyPreRegistrationRepository implements CompanyPreRegistrationRepository {
    constructor(private readonly pool: pg.Pool) {}

    async list(userId: string): Promise<CompanyPreRegistration> {
        const result = await this.pool.query<PreRegisteredGoodRow>(
            `
            SELECT id, user_id, description, category_id, value, size,
                   origin, destination, created_at, updated_at
            FROM pre_registered_goods
            WHERE user_id = $1
            ORDER BY id
            `,
            [userId]
        );
        return {
            userId,
            goods: result.rows.map(mapPreRegisteredGoodRow),
        };
    }

    async saveGood(good: PreRegisteredGood): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO pre_registered_goods (
                id, user_id, description, category_id, value, size,
                origin, destination, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (id) DO UPDATE SET
                user_id = EXCLUDED.user_id,
                description = EXCLUDED.description,
                category_id = EXCLUDED.category_id,
                value = EXCLUDED.value,
                size = EXCLUDED.size,
                origin = EXCLUDED.origin,
                destination = EXCLUDED.destination,
                updated_at = EXCLUDED.updated_at
            `,
            [
                good.id,
                good.userId,
                good.description,
                good.categoryId,
                good.value,
                good.size,
                good.origin,
                good.destination,
                good.createdAt,
                good.updatedAt,
            ]
        );
    }

    async findGood(userId: string, goodId: string): Promise<PreRegisteredGood | null> {
        const result = await this.pool.query<PreRegisteredGoodRow>(
            `
            SELECT id, user_id, description, category_id, value, size,
                   origin, destination, created_at, updated_at
            FROM pre_registered_goods
            WHERE user_id = $1 AND id = $2
            `,
            [userId, goodId]
        );
        const row = result.rows[0];
        return row ? mapPreRegisteredGoodRow(row) : null;
    }

    async deleteGood(userId: string, goodId: string): Promise<boolean> {
        const result = await this.pool.query(
            'DELETE FROM pre_registered_goods WHERE user_id = $1 AND id = $2',
            [userId, goodId]
        );
        return (result.rowCount ?? 0) > 0;
    }
}

function mapPreRegisteredGoodRow(row: PreRegisteredGoodRow): PreRegisteredGood {
    return {
        id: row.id,
        userId: row.user_id,
        description: row.description,
        categoryId: row.category_id,
        value: row.value !== null ? Number(row.value) : null,
        size: row.size !== null ? Number(row.size) : null,
        origin: row.origin,
        destination: row.destination,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
