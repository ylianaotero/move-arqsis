/**
 * Dato que atraviesa el pipeline de preprocesamiento de texto antes de una estrategia de clasificación.
 */
export interface TextProcessingData {
    readonly description: string;
    normalizedText?: string;
    tokens?: string[];
}

/**
 * Crea el TextProcessingData inicial para pasarle al pipeline a partir del texto crudo de la descripción del bien a transportar.
 */
export function createTextProcessingData(rawDescription: string): TextProcessingData {
    return { description: rawDescription };
}
