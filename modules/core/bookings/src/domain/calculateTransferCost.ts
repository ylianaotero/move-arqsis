import { getDistance } from 'geolib';
import type { GeoLocation } from '@move/shared/domain';

import { BookingValidationError } from './errors';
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
    const distanceMeters = getDistance(
        { latitude: origin.latitude, longitude: origin.longitude },
        { latitude: destination.latitude, longitude: destination.longitude }
    );

    if (distanceMeters <= 0) {
        throw new BookingValidationError(['Origin and destination must be different locations.']);
    }

    const maxSurchargePercent = surchargePercents.reduce(
        (max, percent) => (percent > max ? percent : max),
        0
    );
    const baseCost = distanceMeters * PRICE_PER_METER;
    return roundCurrency(baseCost * (1 + maxSurchargePercent / 100));
}
