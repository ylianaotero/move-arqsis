import type { ClassificationStrategy } from '../ClassificationStrategy';
import type { ClassificationResult } from '../../types/ClassificationResult';
import type { TextProcessingData } from '../../types/TextProcessingData';

/** Keyword with optional weight: those from the category name weigh more than those from the description. */
export type WeightedKeyword = { term: string; weight?: number };

export type KeywordRule = {
    categoryId: string; // MOVE category ID
    // Keywords to search for in the normalized text. Can be a plain string (weight 1) or weighted.
    keywords: Array<string | WeightedKeyword>;
};

/**
 * The strategy sums the score of the keywords that appear in the normalized text
 * (occurrences x weight). The category with the highest score is the one chosen.
 */
export class KeywordHeuristicStrategy implements ClassificationStrategy {
    readonly id: string;

    constructor(
        private rules: KeywordRule[],
        id = 'keyword-heuristic'
    ) {
        this.id = id;
    }

    refreshRules(rules: KeywordRule[]): void {
        this.rules = rules;
    }

    classify(data: TextProcessingData): ClassificationResult {
        const normalizedText = data.normalizedText ?? '';

        let matches = new Map<string, number>();  // Map<categoryId, score>

        // If a keyword appears in the normalized text, (occurrences x weight) is added to the category
        for (const rule of this.rules) {
            for (const keyword of rule.keywords) {
                const term = typeof keyword === 'string' ? keyword : keyword.term;
                const weight = typeof keyword === 'string' ? 1 : keyword.weight ?? 1;
                const count = normalizedText.split(term).length - 1;
                if (count > 0) {
                    const score = count * weight;
                    matches.set(rule.categoryId, (matches.get(rule.categoryId) ?? 0) + score);
                }
            }
        }

        if (matches.size === 0) {
            return { categoryId: null, strategyId: this.id };
        }

        // Return the category with the highest number of matches
        const maxCategoryId = Array.from(matches.entries()).reduce((a, b) => a[1] > b[1] ? a : b)[0];
        return { categoryId: maxCategoryId, strategyId: this.id };
    }
}
