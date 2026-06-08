import type { CategoryRule } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import { InMemoryCategoryRuleRepository } from '../../src';

const NOW = new Date('2026-01-01T12:00:00Z');

function rule(categoryId: string, overrides: Partial<CategoryRule> = {}): CategoryRule {
    return {
        categoryId,
        requiresMonitoring: true,
        generatesAlerts: false,
        costSurchargePercent: 10,
        createdAt: NOW,
        updatedAt: NOW,
        ...overrides,
    };
}

describe('InMemoryCategoryRuleRepository', () => {
    it('saves and finds a rule by categoryId', async () => {
        const repository = new InMemoryCategoryRuleRepository();

        await repository.save(rule('56'));

        await expect(repository.findByCategoryId('56')).resolves.toMatchObject({ categoryId: '56' });
        await expect(repository.findByCategoryId('missing')).resolves.toBeNull();
    });

    it('upserts the rule for a category instead of duplicating it', async () => {
        const repository = new InMemoryCategoryRuleRepository();

        await repository.save(rule('56', { costSurchargePercent: 10 }));
        await repository.save(rule('56', { costSurchargePercent: 25 }));

        const rules = await repository.list();
        expect(rules).toHaveLength(1);
        expect(rules[0]?.costSurchargePercent).toBe(25);
    });

    it('lists every rule', async () => {
        const repository = new InMemoryCategoryRuleRepository();

        await repository.save(rule('56'));
        await repository.save(rule('166'));

        await expect(repository.list()).resolves.toHaveLength(2);
    });

    it('reports whether a delete removed something', async () => {
        const repository = new InMemoryCategoryRuleRepository();
        await repository.save(rule('56'));

        await expect(repository.delete('56')).resolves.toBe(true);
        await expect(repository.delete('56')).resolves.toBe(false);
    });
});
