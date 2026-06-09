/**
 * Catalog's read model of which MOVE categories were already used in bookings.
 * Backs the F8 guard that refuses deleting a category/rule with historical usage.
 */
export interface CategoryUsage {
    markUsed(categoryId: string): Promise<void>;
    isUsed(categoryId: string): Promise<boolean>;
}
