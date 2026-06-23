import { describe, expect, it } from 'vitest';

import type { CategoryRule } from '../../domain';

describe('CategoryRule', () => {
    it('describe una regla data-driven asociada a una categoría', () => {
        const createdAt = new Date('2026-01-01T00:00:00.000Z');
        const updatedAt = new Date('2026-01-02T00:00:00.000Z');

        const rule: CategoryRule = {
            categoryId: '56',
            requiresMonitoring: true,
            generatesAlerts: false,
            costSurchargePercent: 15,
            requiresRefrigeration: true,
            allowedVehicleTypes: ['van', 'truck'],
            createdAt,
            updatedAt,
        };

        expect(rule).toEqual({
            categoryId: '56',
            requiresMonitoring: true,
            generatesAlerts: false,
            costSurchargePercent: 15,
            requiresRefrigeration: true,
            allowedVehicleTypes: ['van', 'truck'],
            createdAt,
            updatedAt,
        });
    });

    it('admite costSurchargePercent en 0 cuando no hay recargo', () => {
        const now = new Date();

        const rule: CategoryRule = {
            categoryId: '9',
            requiresMonitoring: false,
            generatesAlerts: false,
            costSurchargePercent: 0,
            requiresRefrigeration: false,
            allowedVehicleTypes: [],
            createdAt: now,
            updatedAt: now,
        };

        expect(rule.costSurchargePercent).toBe(0);
    });
});
