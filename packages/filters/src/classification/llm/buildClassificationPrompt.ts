export type PromptCategory = {
    categoryId: string;
    label: string;
};

/**
 * Prompt de clasificación: el modelo debe devolver solo un categoryId del catálogo o NONE.
 */
export function buildClassificationPrompt(description: string, categories: PromptCategory[]): string {
    const catalogLines = categories
        .map((c) => `- ${c.categoryId}: ${c.label}`)
        .join('\n');

    return [
        'Eres un clasificador de bienes para el sistema de transporte MOVE.',
        'Debes elegir una unica categoría del catálogo según la descripción del bien.',
        '',
        'Las categorías que puedes elegir son las siguientes (debes usar exactamente el categoryId indicado):',
        catalogLines,
        '',
        `Descripción del bien: "${description}"`,
        '',
        'Respondé con una sola línea:',
        '- el categoryId exacto de la lista, o',
        '- NONE si ninguna categoría aplica.',
        'No agregues justificaciones ni texto adicional.',
    ].join('\n');
}
