import type { WeightedKeyword } from '@move/filters';
import type { MoveCategory } from '@move/shared/domain';

const STOPWORDS = new Set([
    'para', 'con', 'los', 'las', 'del', 'por', 'una', 'uno', 'más', 'sus', 'que', 'and', 'the', 'for',
]);

/** Las keywords del nombre identifican a la categoría; las de la descripción solo aportan ejemplos. */
const NAME_WEIGHT = 3;
const DESCRIPTION_WEIGHT = 1;

/**
 * Derives weighted keywords from a MOVE category's names and example description, for the heuristic
 * strategy. Name keywords outweigh description keywords so a name match is not overridden by a word
 * that only appears in another category's examples. Adds an approximate singular form to tolerate
 * the catalog's plurals (e.g. "monitores" -> "monitor").
 */
export function deriveKeywords(category: MoveCategory): WeightedKeyword[] {
    const byTerm = new Map<string, number>();

    const collect = (text: string, weight: number): void => {
        for (const term of tokenize(text)) {
            byTerm.set(term, Math.max(byTerm.get(term) ?? 0, weight));
        }
    };

    collect(`${category.nameEs} ${category.nameEn}`, NAME_WEIGHT);
    collect(category.description, DESCRIPTION_WEIGHT);

    return Array.from(byTerm, ([term, weight]) => ({ term, weight }));
}

/** Splits text into keywords (>= 4 chars, no stopwords) plus an approximate singular form. */
function tokenize(text: string): string[] {
    const tokens = text
        .toLowerCase()
        .split(/[^a-záéíóúñ0-9]+/i)
        .filter((token) => token.length >= 4 && !STOPWORDS.has(token));

    const keywords = new Set<string>();
    for (const token of tokens) {
        keywords.add(token);
        if (token.length > 5 && token.endsWith('es')) {
            keywords.add(token.slice(0, -2));
        } else if (token.length > 4 && token.endsWith('s')) {
            keywords.add(token.slice(0, -1));
        }
    }
    return Array.from(keywords);
}
