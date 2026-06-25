/**
 * Extracts a valid categoryId from the LLM response.
 * If there is no match with the catalog, returns null.
 */
export function parseCategoryFromLlmResponse(
    raw: string,
    allowedCategoryIds: readonly string[],
    noneToken = 'NONE'
): string | null {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
        return null;
    }

    const normalized = trimmed
        .replace(/^\s*[-*•]\s*/gm, '')
        .replace(/^["'`]+|["'`]+$/g, '')
        .trim();

    const firstLine = normalized.split(/\r?\n/)[0]?.trim() ?? '';
    const firstToken = firstLine.split(/\s+/)[0]?.replace(/^["'`]+|["'`.,;:]+$/g, '') ?? '';

    if (firstToken.toUpperCase() === noneToken.toUpperCase()) {
        return null;
    }

    const byFirstToken = allowedCategoryIds.find((id) => id.toLowerCase() === firstToken.toLowerCase());
    if (byFirstToken) {
        return byFirstToken;
    }

    const mentioned = findMentionedCategoryIds(normalized, allowedCategoryIds);
    if (mentioned.length === 1) {
        return mentioned[0]!;
    }

    if (mentioned.length > 1) {
        const onFirstLine = findMentionedCategoryIds(firstLine, allowedCategoryIds);
        if (onFirstLine.length === 1) {
            return onFirstLine[0]!;
        }
    }

    return null;
}

/** Matches catalog ids as whole tokens. */
function findMentionedCategoryIds(text: string, allowedCategoryIds: readonly string[]): string[] {
    const found = new Set<string>();

    for (const id of allowedCategoryIds) {
        const pattern = new RegExp(`(^|[^0-9])${escapeRegExp(id)}([^0-9]|$)`);
        if (pattern.test(text)) {
            found.add(id);
        }
    }

    return [...found];
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
