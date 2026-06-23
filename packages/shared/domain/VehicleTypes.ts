/** Operational vehicle types used in F10/F12 and F8 category rules. */
export const VEHICLE_TYPES = ['auto', 'van', 'truck'] as const;

export type VehicleType = (typeof VEHICLE_TYPES)[number];

const VEHICLE_TYPE_RANK: Record<VehicleType, number> = {
    auto: 1,
    van: 2,
    truck: 3,
};

export function isVehicleType(value: string): value is VehicleType {
    return (VEHICLE_TYPES as readonly string[]).includes(value);
}

/** Returns rank for hierarchy checks (auto < van < truck), or null if unknown. */
export function vehicleTypeRank(type: string): number | null {
    if (!isVehicleType(type)) {
        return null;
    }
    return VEHICLE_TYPE_RANK[type];
}
