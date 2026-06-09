import type { MoveCategory } from '@move/shared/domain';

import type { CategoryRepository } from '../application/contracts/CategoryRepository';

/**
 * In-memory implementation of the mutable category catalog (F8).
 *
 * Seeded with the CSV categories (marked `source: 'csv'`) and extended at runtime with admin
 * categories. Order of insertion is preserved so the CSV categories are listed first.
 */
export class InMemoryCategoryRepository implements CategoryRepository {
    private readonly categories = new Map<string, MoveCategory>();

    constructor(seed: MoveCategory[] = []) {
        for (const category of seed) {
            this.categories.set(category.id, { ...category, source: category.source ?? 'csv' });
        }
    }

    async list(): Promise<MoveCategory[]> {
        return Array.from(this.categories.values());
    }

    async findById(id: string): Promise<MoveCategory | null> {
        return this.categories.get(id) ?? null;
    }

    async exists(id: string): Promise<boolean> {
        return this.categories.has(id);
    }

    async save(category: MoveCategory): Promise<void> {
        this.categories.set(category.id, { ...category });
    }

    async delete(id: string): Promise<boolean> {
        return this.categories.delete(id);
    }
}
