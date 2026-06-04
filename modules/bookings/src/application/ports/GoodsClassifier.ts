/**
 * Result of classifying a good's description.
 * A null `categoryId` means the MOVE category could not be determined.
 */
export interface GoodsClassification {
    categoryId: string | null;
    /** Identifier of the strategy that produced the result (traceability, R10). */
    strategyId: string;
}

/**
 * Goods classification port. The bookings module depends on this abstraction and not on the
 * concrete pipeline: the implementation (Pipes & Filters + Strategy, ADR 003) lives in
 * `@move/filters` and is injected as an adapter. This allows swapping/combining strategies
 * (local generative AI, semantic search, heuristic) as required by R10 (modifiability).
 */
export interface GoodsClassifier {
    classify(description: string): Promise<GoodsClassification>;
}
