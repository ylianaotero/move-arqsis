/**
 * MOVE catalog category, as it comes in the categories CSV
 * (`packages/shared/infrastructure/data/product-categories.csv`).
 *
 * `id` is the catalog identifier (the CSV `id` column); it is the value used as `categoryId`
 * in classification and in `Good`/`Booking`.
 */
export interface MoveCategory {
    id: string;
    /** English name (`category_name` column). */
    nameEn: string;
    /** Spanish name (`category_name_es` column). */
    nameEs: string;
    /** Description with example goods of the category (`description` column). */
    description: string;
}

/**
 * Representative text of the category to feed the classification strategies
 * (semantic search, LLM, etc.). Combines names and description.
 */
export function categoryRepresentativeText(category: MoveCategory): string {
    return [category.nameEs, category.nameEn, category.description]
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
        .join('. ');
}
