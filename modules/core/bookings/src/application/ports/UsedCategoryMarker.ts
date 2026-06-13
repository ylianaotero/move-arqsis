/** Marks MOVE categories as used by bookings so catalog rules can enforce historical usage guards. */
export interface UsedCategoryMarker {
    markCategoriesUsed(categoryIds: string[]): Promise<void>;
}
