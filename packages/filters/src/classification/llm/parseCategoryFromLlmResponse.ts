/**
 * Extrae un categoryId válido de la respuesta del LLM.
 * Si no hay coincidencia con el catálogo, devuelve null.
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

    const firstToken = trimmed.split(/\s+/)[0]?.replace(/^["'`]+|["'`.,;:]+$/g, '') ?? '';
    if (firstToken.toUpperCase() === noneToken.toUpperCase()) {
        return null;
    }

    const byFirstToken = allowedCategoryIds.find((id) => id.toLowerCase() === firstToken.toLowerCase());
    if (byFirstToken) {
        return byFirstToken;
    }

    const lowerRaw = trimmed.toLowerCase();
    const contained = allowedCategoryIds.filter((id) => lowerRaw.includes(id.toLowerCase()));
    if (contained.length === 1) {
        return contained[0]!;
    }

    return null;
}
