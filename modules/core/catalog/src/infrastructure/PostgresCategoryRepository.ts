import type pg from 'pg';

import type { MoveCategory, MoveCategorySource } from '@move/shared/domain';

import type { CategoryRepository } from '../application/contracts/CategoryRepository';

interface CategoryRow {
    id: string;
    name_en: string;
    name_es: string;
    description: string;
    source: MoveCategorySource;
}

export class PostgresCategoryRepository implements CategoryRepository {
    constructor(private readonly pool: pg.Pool) {}

    async list(): Promise<MoveCategory[]> {
        const result = await this.pool.query<CategoryRow>(
            `
            SELECT id, name_en, name_es, description, source
            FROM categories
            ORDER BY CASE source WHEN 'csv' THEN 0 ELSE 1 END, id
            `
        );
        return result.rows.map(mapCategoryRow);
    }

    async findById(id: string): Promise<MoveCategory | null> {
        const result = await this.pool.query<CategoryRow>(
            `
            SELECT id, name_en, name_es, description, source
            FROM categories
            WHERE id = $1
            `,
            [id]
        );
        const row = result.rows[0];
        return row ? mapCategoryRow(row) : null;
    }

    async exists(id: string): Promise<boolean> {
        const result = await this.pool.query<{ found: boolean }>(
            `SELECT EXISTS (SELECT 1 FROM categories WHERE id = $1) AS found`,
            [id]
        );
        return result.rows[0]?.found ?? false;
    }

    async save(category: MoveCategory): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO categories (id, name_en, name_es, description, source)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (id) DO UPDATE SET
                name_en = EXCLUDED.name_en,
                name_es = EXCLUDED.name_es,
                description = EXCLUDED.description,
                source = EXCLUDED.source
            `,
            [
                category.id,
                category.nameEn,
                category.nameEs,
                category.description,
                category.source ?? 'csv',
            ]
        );
    }

    async delete(id: string): Promise<boolean> {
        const result = await this.pool.query('DELETE FROM categories WHERE id = $1', [id]);
        return (result.rowCount ?? 0) > 0;
    }
}

function mapCategoryRow(row: CategoryRow): MoveCategory {
    return {
        id: row.id,
        nameEn: row.name_en,
        nameEs: row.name_es,
        description: row.description,
        source: row.source,
    };
}
