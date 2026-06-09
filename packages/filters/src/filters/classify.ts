import type { ClassificationStrategy } from '../classification/ClassificationStrategy';
import type { FilterFunction } from '../pipeline/Pipeline';
import type { TextProcessingData } from '../types/TextProcessingData';

/**
 * Turns a {@link ClassificationStrategy} into the last filter of the pipeline (after normalizing and tokenizing).
 */
export function createClassificationFilter(strategy: ClassificationStrategy): FilterFunction<TextProcessingData> {
    return async (ctx: TextProcessingData): Promise<TextProcessingData> => {
        const classification = await strategy.classify(ctx);
        return { ...ctx, classification };
    };
}
