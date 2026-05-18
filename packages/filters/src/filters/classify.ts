import type { ClassificationStrategy } from '../classification/ClassificationStrategy';
import type { FilterFunction } from '../pipeline/Pipeline';
import type { TextProcessingData } from '../types/TextProcessingData';

/**
 * Convierte una {@link ClassificationStrategy} en el ultimo filtro del pipeline (tras normalizar y tokenizar).
 */
export function createClassificationFilter(strategy: ClassificationStrategy): FilterFunction<TextProcessingData> {
    return async (ctx: TextProcessingData): Promise<TextProcessingData> => {
        const classification = await strategy.classify(ctx);
        return { ...ctx, classification };
    };
}
