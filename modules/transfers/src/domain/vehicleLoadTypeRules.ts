import { vehicleTypeRank } from '@move/shared/domain';

import type { Vehicle } from './Vehicle';

/**
 * Load total → minimum vehicle type (auto < van < truck). Complements F8 category rules in F12.
 *
 * | totalGoodsLoad | Minimum type      |
 * |----------------|-------------------|
 * | ≤ 10           | none (by load)    |
 * | 11 – 40        | van               |
 * | > 40           | truck             |
 */
export const LOAD_TYPE_THRESHOLDS = {
    vanMinLoad: 11,
    truckMinLoad: 41,
} as const;

export function requiredVehicleTypeRankFromLoad(load: number): number | null {
    if (load >= LOAD_TYPE_THRESHOLDS.truckMinLoad) {
        return vehicleTypeRank('truck');
    }
    if (load >= LOAD_TYPE_THRESHOLDS.vanMinLoad) {
        return vehicleTypeRank('van');
    }
    return null;
}

export function validateVehicleTypeForLoad(load: number, vehicle: Vehicle): string[] {
    const requiredRank = requiredVehicleTypeRankFromLoad(load);
    if (requiredRank === null) {
        return [];
    }

    const vehicleRank = vehicleTypeRank(vehicle.type);
    if (vehicleRank === null) {
        return [`Vehicle type "${vehicle.type}" is not supported.`];
    }
    if (vehicleRank < requiredRank) {
        return [
            `Vehicle type "${vehicle.type}" does not meet the minimum required for goods load (${load}).`,
        ];
    }
    return [];
}
