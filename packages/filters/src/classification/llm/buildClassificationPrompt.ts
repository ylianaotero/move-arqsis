export type PromptCategory = {
    categoryId: string;
    label: string;
};

/**
 * Classification prompt: the model must return only a categoryId from the catalog or NONE.
 */
export function buildClassificationPrompt(description: string, categories: PromptCategory[]): string {
    const catalogLines = categories
        .map((c) => `- ${c.categoryId}: ${c.label}`)
        .join('\n');

    return [
        'Eres un clasificador de bienes para el sistema de transporte MOVE.',
        'Debes elegir la categoría del catálogo que mejor describe el bien.',
        'La lista está ordenada de más a menos similar a la descripción.',
        '',
        'Catálogo (usa exactamente el categoryId numérico):',
        catalogLines,
        '',
        `Descripción del bien: "${description}"`,
        '',
        'Respondé con una sola línea: el categoryId numérico de la mejor categoría de la lista.',
        'Usá NONE solo si ninguna categoría de la lista aplica en absoluto.',
        'Ejemplo de formato: 56',
        'No uses guiones, viñetas ni explicaciones.',
    ].join('\n');
}
