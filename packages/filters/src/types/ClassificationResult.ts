/**
 * Output of the classification step (Strategy). A null categoryId indicates that no automatic category could be assigned.
 */
export interface ClassificationResult {
    categoryId: string | null;
    
    /** Identifier of the strategy that produced this result, providing traceability */
    strategyId: string;
}
