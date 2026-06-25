import type { GoodsClassification, GoodsClassifier } from '../../src/application/ports/GoodsClassifier';

/**
 * Test classifier: maps description -> category according to a dictionary.
 * If the description is not in the map, returns a null categoryId (unclassified).
 */
export function createStubClassifier(
    categoryByDescription: Record<string, string | null>,
    strategyId = 'stub'
): GoodsClassifier {
    return {
        classify: async (description: string): Promise<GoodsClassification> => ({
            categoryId: categoryByDescription[description] ?? null,
            strategyId,
        }),
        refreshCategories: async () => {},
    };
}

/** Classifier that always fails, to test the degraded mode (R7). */
export function createFailingClassifier(): GoodsClassifier {
    return {
        classify: async (): Promise<GoodsClassification> => {
            throw new Error('classifier unavailable');
        },
        refreshCategories: async () => {},
    };
}
