import type { ClassificationResult } from './ClassificationResult';

/**
 * Dato que atraviesa el pipeline 
 */
export interface TextProcessingData {
    readonly description: string;
    normalizedText?: string;
    tokens?: string[];
    /** Presente tras el ultimo filtro cuando el pipeline incluye una {@link ClassificationStrategy}. */
    classification?: ClassificationResult;
}

/**
 * Crea el TextProcessingData inicial para pasarle al pipeline a partir del texto crudo de la descripción del bien a transportar.
 */
export function createTextProcessingData(rawDescription: string): TextProcessingData {
    return { description: rawDescription };
}
