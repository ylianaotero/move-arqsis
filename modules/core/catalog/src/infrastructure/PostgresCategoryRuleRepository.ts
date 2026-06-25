import type pg from 'pg';

import type { CategoryRule } from '@move/shared/domain';

import type { CategoryRuleRepository } from '../application/contracts/CategoryRuleRepository';

interface CategoryRuleRow {
    category_id: string;
    requires_monitoring: boolean;
    generates_alerts: boolean;
    cost_surcharge_percent: number;
    requires_refrigeration: boolean;
    allowed_vehicle_types: string[];
    created_at: Date;
    updated_at: Date;
}

export class PostgresCategoryRuleRepository implements CategoryRuleRepository {
    constructor(private readonly pool: pg.Pool) {}

    async list(): Promise<CategoryRule[]> {
        const result = await this.pool.query<CategoryRuleRow>(
            `
            SELECT category_id, requires_monitoring, generates_alerts,
                   cost_surcharge_percent, requires_refrigeration, allowed_vehicle_types,
                   created_at, updated_at
            FROM category_rules
            ORDER BY category_id
            `
        );
        return result.rows.map(mapCategoryRuleRow);
    }

    async findByCategoryId(categoryId: string): Promise<CategoryRule | null> {
        const result = await this.pool.query<CategoryRuleRow>(
            `
            SELECT category_id, requires_monitoring, generates_alerts,
                   cost_surcharge_percent, requires_refrigeration, allowed_vehicle_types,
                   created_at, updated_at
            FROM category_rules
            WHERE category_id = $1
            `,
            [categoryId]
        );
        const row = result.rows[0];
        return row ? mapCategoryRuleRow(row) : null;
    }

    async save(rule: CategoryRule): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO category_rules (
                category_id, requires_monitoring, generates_alerts,
                cost_surcharge_percent, requires_refrigeration, allowed_vehicle_types,
                created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (category_id) DO UPDATE SET
                requires_monitoring = EXCLUDED.requires_monitoring,
                generates_alerts = EXCLUDED.generates_alerts,
                cost_surcharge_percent = EXCLUDED.cost_surcharge_percent,
                requires_refrigeration = EXCLUDED.requires_refrigeration,
                allowed_vehicle_types = EXCLUDED.allowed_vehicle_types,
                updated_at = EXCLUDED.updated_at
            `,
            [
                rule.categoryId,
                rule.requiresMonitoring,
                rule.generatesAlerts,
                rule.costSurchargePercent,
                rule.requiresRefrigeration,
                JSON.stringify(rule.allowedVehicleTypes),
                rule.createdAt,
                rule.updatedAt,
            ]
        );
    }

    async delete(categoryId: string): Promise<boolean> {
        const result = await this.pool.query('DELETE FROM category_rules WHERE category_id = $1', [
            categoryId,
        ]);
        return (result.rowCount ?? 0) > 0;
    }
}

function mapCategoryRuleRow(row: CategoryRuleRow): CategoryRule {
    return {
        categoryId: row.category_id,
        requiresMonitoring: row.requires_monitoring,
        generatesAlerts: row.generates_alerts,
        costSurchargePercent: row.cost_surcharge_percent,
        requiresRefrigeration: row.requires_refrigeration,
        allowedVehicleTypes: row.allowed_vehicle_types ?? [],
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
