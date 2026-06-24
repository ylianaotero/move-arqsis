export interface CategorySurchargeResolver {
    maxSurchargePercentForCategoryIds(categoryIds: readonly string[]): Promise<number>;
}
