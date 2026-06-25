import type { ClassificationResult } from './ClassificationResult';

/**
 * Data that flows through the pipeline.
 */
export interface TextProcessingData {
    readonly description: string;
    normalizedText?: string;
    tokens?: string[];
    /** Present after the last filter when the pipeline includes a {@link ClassificationStrategy}. */
    classification?: ClassificationResult;
}

/**
 * Creates the initial TextProcessingData to feed the pipeline from the raw description text of the good to be transported.
 */
export function createTextProcessingData(rawDescription: string): TextProcessingData {
    return { description: rawDescription };
}
