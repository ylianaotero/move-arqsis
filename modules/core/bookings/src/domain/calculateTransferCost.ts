import type { GeoLocation } from '@move/shared/domain';

import { BookingValidationError } from './errors';
import { geoDistanceMeters, SAME_LOCATION_ERROR } from './geoValidation';
import { PRICE_PER_METER } from './pricingConstants';

function roundCurrency(value: number): number {
    return Math.round(value * 100) / 100;
}

/**
 * F5 — straight-line distance (haversine) × price per meter, plus max category surcharge %.
 */
export function calculateTransferCost(
    origin: GeoLocation,
    destination: GeoLocation,
    surchargePercents: readonly number[]
): number {
    const distanceMeters = geoDistanceMeters(origin, destination);

    if (distanceMeters <= 0) {
        throw new BookingValidationError([SAME_LOCATION_ERROR]);
    }

    const maxSurchargePercent = surchargePercents.reduce(
        (max, percent) => (percent > max ? percent : max),
        0
    );
    const baseCost = distanceMeters * PRICE_PER_METER;
    return roundCurrency(baseCost * (1 + maxSurchargePercent / 100));
}
