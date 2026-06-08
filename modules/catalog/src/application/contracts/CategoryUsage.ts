/**
 * Read model owned by the catalog module. It records which MOVE categories have already been
 * used by bookings, so F8 can refuse deleting a category/rule once it has historical usage.
 */
export interface CategoryUsage {
    markUsed(categoryId: string): Promise<void>;
    isUsed(categoryId: string): Promise<boolean>;
}
