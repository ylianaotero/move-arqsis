import type { CategoryRule } from '@move/shared/domain';

import type { CategoryRuleRepository } from '../application/contracts/CategoryRuleRepository';

/**
 * In-memory implementation of the data-driven category rules store (F8).
 *
 * Rules are keyed by `categoryId`; `save` upserts the rule for its category.
 */
export class InMemoryCategoryRuleRepository implements CategoryRuleRepository {
    private readonly rulesByCategoryId = new Map<string, CategoryRule>();

    async list(): Promise<CategoryRule[]> {
        return Array.from(this.rulesByCategoryId.values());
    }

    async findByCategoryId(categoryId: string): Promise<CategoryRule | null> {
        return this.rulesByCategoryId.get(categoryId) ?? null;
    }

    async save(rule: CategoryRule): Promise<void> {
        this.rulesByCategoryId.set(rule.categoryId, { ...rule });
    }

    async delete(categoryId: string): Promise<boolean> {
        return this.rulesByCategoryId.delete(categoryId);
    }
}
