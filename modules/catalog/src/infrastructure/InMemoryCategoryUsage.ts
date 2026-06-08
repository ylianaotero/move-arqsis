import type { CategoryUsage } from '../application/contracts/CategoryUsage';

/** In-memory read model for category usage, fed by booking events. */
export class InMemoryCategoryUsage implements CategoryUsage {
    private readonly usedCategoryIds = new Set<string>();

    async markUsed(categoryId: string): Promise<void> {
        this.usedCategoryIds.add(categoryId);
    }

    async isUsed(categoryId: string): Promise<boolean> {
        return this.usedCategoryIds.has(categoryId);
    }
}
