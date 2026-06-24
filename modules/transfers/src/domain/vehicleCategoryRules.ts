import type { BookingCategorySnapshot } from '@move/shared/domain';
import { vehicleTypeRank } from '@move/shared/domain';

import { requiredVehicleTypeRankFromLoad } from './vehicleLoadTypeRules';
import { totalGoodsLoad, type TransferGoodSnapshot } from './Transfer';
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
        errors.push(...vehicleTypeErrorsForRequiredRank(requiredRank, vehicle, 'category'));
    }

    return errors;
}

/**
 * F12: validates vehicle against F8 snapshots and load-based minimum type (max rank of both).
 */
export function validateVehicleForTransfer(
    categories: readonly BookingCategorySnapshot[],
    goods: readonly TransferGoodSnapshot[],
    vehicle: Vehicle
): string[] {
    const errors: string[] = [];

    if (categories.some((category) => category.requiresRefrigeration)) {
        if (vehicle.customCharacteristics[REFRIGERATED_CHARACTERISTIC] !== 'true') {
            errors.push('Vehicle must be refrigerated for this transfer.');
        }
    }

    const load = totalGoodsLoad(goods);
    const categoryRank = requiredVehicleTypeRank(categories);
    const loadRank = requiredVehicleTypeRankFromLoad(load);
    const bindingRank = mergeRequiredRanks(categoryRank, loadRank);

    if (bindingRank !== null) {
        const loadBinds =
            loadRank !== null &&
            loadRank === bindingRank &&
            (categoryRank === null || loadRank > categoryRank);
        errors.push(
            ...vehicleTypeErrorsForRequiredRank(
                bindingRank,
                vehicle,
                loadBinds ? 'load' : 'category',
                loadBinds ? load : undefined
            )
        );
    }

    return errors;
}

function mergeRequiredRanks(
    categoryRank: number | null,
    loadRank: number | null
): number | null {
    if (categoryRank === null) {
        return loadRank;
    }
    if (loadRank === null) {
        return categoryRank;
    }
    return Math.max(categoryRank, loadRank);
}

function vehicleTypeErrorsForRequiredRank(
    requiredRank: number,
    vehicle: Vehicle,
    source: 'category' | 'load',
    load?: number
): string[] {
    const vehicleRank = vehicleTypeRank(vehicle.type);
    if (vehicleRank === null) {
        return [`Vehicle type "${vehicle.type}" is not supported.`];
    }
    if (vehicleRank >= requiredRank) {
        return [];
    }
    if (source === 'load' && load !== undefined) {
        return [
            `Vehicle type "${vehicle.type}" does not meet the minimum required for goods load (${load}).`,
        ];
    }
    return [
        `Vehicle type "${vehicle.type}" does not meet the minimum required type for this transfer.`,
    ];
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
