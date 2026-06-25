import { beforeEach, describe, expect, it } from 'vitest';

import type { CategoryRule } from '@move/shared/domain';

import type { CategoryRuleRepository } from '../../src/application/contracts/CategoryRuleRepository';

const NOW = new Date('2026-01-01T12:00:00Z');

export function sampleCategoryRule(
    categoryId: string,
    overrides: Partial<CategoryRule> = {}
): CategoryRule {
    return {
        categoryId,
        requiresMonitoring: true,
        generatesAlerts: false,
        costSurchargePercent: 10,
        requiresRefrigeration: false,
        allowedVehicleTypes: [],
        createdAt: NOW,
        updatedAt: NOW,
        ...overrides,
    };
}

/**
 * Shared behavior checklist for any {@link CategoryRuleRepository} adapter.
 */
export function describeCategoryRuleRepositoryContract(
    title: string,
    createRepository: () => CategoryRuleRepository | Promise<CategoryRuleRepository>
): void {
    describe(title, () => {
        let repository: CategoryRuleRepository;

        beforeEach(async () => {
            repository = await createRepository();
        });

        it('saves and finds a rule by categoryId', async () => {
            await repository.save(sampleCategoryRule('56'));

            await expect(repository.findByCategoryId('56')).resolves.toMatchObject({
                categoryId: '56',
            });
            await expect(repository.findByCategoryId('missing')).resolves.toBeNull();
        });

        it('upserts the rule for a category instead of duplicating it', async () => {
            await repository.save(sampleCategoryRule('56', { costSurchargePercent: 10 }));
            await repository.save(sampleCategoryRule('56', { costSurchargePercent: 25 }));

            const rules = await repository.list();
            expect(rules).toHaveLength(1);
            expect(rules[0]?.costSurchargePercent).toBe(25);
        });

        it('lists every rule', async () => {
            await repository.save(sampleCategoryRule('56'));
            await repository.save(sampleCategoryRule('166'));

            await expect(repository.list()).resolves.toHaveLength(2);
        });

        it('reports whether a delete removed something', async () => {
            await repository.save(sampleCategoryRule('56'));

            await expect(repository.delete('56')).resolves.toBe(true);
            await expect(repository.delete('56')).resolves.toBe(false);
        });
    });
}
