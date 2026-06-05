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
}
