/**
 * Business rule associated with a catalog category (F8).
 *
 * Rules are data-driven: an administrator can edit them at runtime through the
 * catalog API without changing code. They are later consumed by F5 (cost
 * surcharge), F12 (vehicle requirements via event snapshot) and F15/F16 (monitoring/alerts).
 *
 * `categoryId` matches the `id` of a {@link MoveCategory}.
 */
export interface CategoryRule {
    categoryId: string;
    requiresMonitoring: boolean;
    generatesAlerts: boolean;
    /** 0 = no surcharge; e.g. 15 = +15%. */
    costSurchargePercent: number;
    /** When true, F12 requires vehicle customCharacteristics.refrigerated === 'true'. */
    requiresRefrigeration: boolean;
    /** Empty = no vehicle type restriction; otherwise subset of {@link VEHICLE_TYPES}. */
    allowedVehicleTypes: string[];
    createdAt: Date;
    updatedAt: Date;
}
