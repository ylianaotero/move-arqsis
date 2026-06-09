import type { TextProcessingData } from '../types/TextProcessingData';
import type { ClassificationResult } from '../types/ClassificationResult';

/**
 * Strategy: interchangeable classification implementations (heuristic, local LLM, semantic search, etc.).
 */
export interface ClassificationStrategy {
    readonly id: string;

    /**
     * Classifies from the already normalized and tokenized text.
     */
    classify(data: TextProcessingData): ClassificationResult | Promise<ClassificationResult>;
}
