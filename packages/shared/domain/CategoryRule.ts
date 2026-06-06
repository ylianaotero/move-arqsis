/**
 * Business rule associated with a catalog category (F8).
 *
 * Rules are data-driven: an administrator can edit them at runtime through the
 * catalog API without changing code. They are later consumed by F5 (cost
 * surcharge) and F15/F16 (monitoring/alerts).
 *
 * `categoryId` matches the `id` of a {@link MoveCategory}.
 */
export interface CategoryRule {
    categoryId: string;
    requiresMonitoring: boolean;
    generatesAlerts: boolean;
    /** 0 = no surcharge; e.g. 15 = +15%. */
    costSurchargePercent: number;
    createdAt: Date;
    updatedAt: Date;
}
