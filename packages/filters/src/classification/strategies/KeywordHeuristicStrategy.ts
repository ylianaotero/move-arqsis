import type { ClassificationStrategy } from '../ClassificationStrategy';
import type { ClassificationResult } from '../../types/ClassificationResult';
import type { TextProcessingData } from '../../types/TextProcessingData';

export type KeywordRule = {
    categoryId: string; // ID de la categoria MOVE
    keywords: string[]; // Keywords a buscar en el texto normalizado para clasificar en esta categoria
};

/**
 * La estrategia es buscar qué tantas veces aparecen las keywords en el texto normalizado. La keyword que más veces aparece es la que se usa para clasificar.
 */
export class KeywordHeuristicStrategy implements ClassificationStrategy {
    readonly id: string;

    constructor(
        private readonly rules: KeywordRule[],
        id = 'keyword-heuristic'
    ) {
        this.id = id;
    }

    classify(data: TextProcessingData): ClassificationResult {
        const normalizedText = data.normalizedText ?? '';

        let matches = new Map<string, number>();  // Map<categoryId, count>

        // Si una keyword aparece en el texto normalizado, se incrementa el contador de la categoria
        for (const rule of this.rules) {
            for (const keyword of rule.keywords) {
                const count = normalizedText.split(keyword).length - 1;
                if (count > 0) {
                    if (matches.has(rule.categoryId)) {
                        matches.set(rule.categoryId, matches.get(rule.categoryId)! + count);
                    } else {
                        matches.set(rule.categoryId, count);
                    }
                }
            }
        }

        if (matches.size === 0) {
            return { categoryId: null, strategyId: this.id };
        }

        // Devolver la categoria con la mayor cantidad de coincidencias
        const maxCategoryId = Array.from(matches.entries()).reduce((a, b) => a[1] > b[1] ? a : b)[0];
        return { categoryId: maxCategoryId, strategyId: this.id };
    }
}
