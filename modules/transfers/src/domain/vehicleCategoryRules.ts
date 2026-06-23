import type { BookingCategorySnapshot } from '@move/shared/domain';
import { vehicleTypeRank } from '@move/shared/domain';

import type { Vehicle } from './Vehicle';

const REFRIGERATED_CHARACTERISTIC = 'refrigerated';

/**
 * Validates a vehicle against F8 category snapshots embedded in the transfer (from bookings.created).
 * Refrigeration: OR across categories. Vehicle type: hierarchy auto < van < truck; required rank is
 * the maximum rank implied by each restricting category's allowed types.
 */
export function validateVehicleForBookingCategories(
    categories: readonly BookingCategorySnapshot[],
    vehicle: Vehicle
): string[] {
    const errors: string[] = [];

    if (categories.some((category) => category.requiresRefrigeration)) {
        if (vehicle.customCharacteristics[REFRIGERATED_CHARACTERISTIC] !== 'true') {
            errors.push('Vehicle must be refrigerated for this transfer.');
        }
    }

    const requiredRank = requiredVehicleTypeRank(categories);
    if (requiredRank !== null) {
        const vehicleRank = vehicleTypeRank(vehicle.type);
        if (vehicleRank === null) {
            errors.push(`Vehicle type "${vehicle.type}" is not supported.`);
        } else if (vehicleRank < requiredRank) {
            errors.push(
                `Vehicle type "${vehicle.type}" does not meet the minimum required type for this transfer.`
            );
        }
    }

    return errors;
}

function requiredVehicleTypeRank(categories: readonly BookingCategorySnapshot[]): number | null {
    let requiredRank: number | null = null;

    for (const category of categories) {
        if (category.allowedVehicleTypes.length === 0) {
            continue;
        }

        let categoryMaxRank = 0;
        for (const type of category.allowedVehicleTypes) {
            const rank = vehicleTypeRank(type);
            if (rank !== null && rank > categoryMaxRank) {
                categoryMaxRank = rank;
            }
        }

        if (categoryMaxRank > 0) {
            requiredRank =
                requiredRank === null ? categoryMaxRank : Math.max(requiredRank, categoryMaxRank);
        }
    }

    return requiredRank;
}
