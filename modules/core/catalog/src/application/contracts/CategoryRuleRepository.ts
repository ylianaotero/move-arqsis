import type { CategoryRule } from '@move/shared/domain';

/**
 * Persistence port for the data-driven category rules (F8).
 *
 * Rules are keyed by `categoryId`; an administrator edits them at runtime
 * through the catalog API without changing code.
 */
export interface CategoryRuleRepository {
    list(): Promise<CategoryRule[]>;
    findByCategoryId(categoryId: string): Promise<CategoryRule | null>;
    save(rule: CategoryRule): Promise<void>;
    delete(categoryId: string): Promise<boolean>;
}
