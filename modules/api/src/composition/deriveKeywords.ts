import type { MoveCategory } from '@move/shared/domain';

const STOPWORDS = new Set([
    'para', 'con', 'los', 'las', 'del', 'por', 'una', 'uno', 'más', 'sus', 'que', 'and', 'the', 'for',
]);

/**
 * Derives simple keywords from a MOVE category's names, for use with the heuristic strategy.
 * Adds an approximate singular form to tolerate the catalog's plurals
 * (e.g. "monitores" -> "monitor").
 */
export function deriveKeywords(category: MoveCategory): string[] {
    const text = `${category.nameEs} ${category.nameEn}`.toLowerCase();
    const tokens = text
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
