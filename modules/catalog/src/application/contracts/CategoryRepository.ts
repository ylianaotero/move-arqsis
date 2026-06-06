import type { MoveCategory } from '@move/shared/domain';

/**
 * Persistence port for the mutable catalog of categories (F8).
 *
 * Seeded with the CSV categories (`source: 'csv'`, read-only) and extended at
 * runtime with admin categories (`source: 'admin'`, full CRUD).
 */
export interface CategoryRepository {
    list(): Promise<MoveCategory[]>;
    findById(id: string): Promise<MoveCategory | null>;
    exists(id: string): Promise<boolean>;
    save(category: MoveCategory): Promise<void>;
    delete(id: string): Promise<boolean>;
}
