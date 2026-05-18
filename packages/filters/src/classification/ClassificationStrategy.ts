import type { TextProcessingData } from '../types/TextProcessingData';
import type { ClassificationResult } from '../types/ClassificationResult';

/**
 * Strategy: implementaciones intercambiables de clasificacion (heurística, LLM local, busqueda semantica, etc.).
 */
export interface ClassificationStrategy {
    readonly id: string;

    /**
     * Clasifica a partir del texto ya normalizado y tokenizado.
     */
    classify(data: TextProcessingData): ClassificationResult | Promise<ClassificationResult>;
}
