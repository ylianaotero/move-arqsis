export interface MoveCategoryValidator {
    isValidCategoryId(categoryId: string): Promise<boolean>;
}