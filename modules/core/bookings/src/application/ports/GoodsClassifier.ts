import type { MoveCategory } from '@move/shared/domain';

export interface GoodsClassification {
    categoryId: string | null;
    strategyId: string;
}

/**
 * Goods classification port. The concrete implementation 
 * lives in `@move/filters` and is injected as an adapter.
 */
export interface GoodsClassifier {
    classify(description: string): Promise<GoodsClassification>;

    /** Replaces the MOVE categories used by the underlying classification strategy. */
    refreshCategories(categories: MoveCategory[]): Promise<void>;
}
