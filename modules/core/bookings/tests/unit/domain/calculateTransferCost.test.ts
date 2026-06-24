import { describe, expect, it } from 'vitest';

import { calculateTransferCost } from '../../../src/domain/calculateTransferCost';
import { PRICE_PER_METER } from '../../../src/domain/pricingConstants';
import { CENTRO, POCITOS } from '../../fixtures/geoLocations';

describe('calculateTransferCost', () => {
    it('applies price per meter without surcharge', () => {
        const cost = calculateTransferCost(CENTRO, POCITOS, [0]);
        expect(cost).toBeGreaterThan(0);
        expect(cost).toBe(calculateTransferCost(CENTRO, POCITOS, []));
    });

    it('applies the maximum surcharge percent', () => {
        const withoutSurcharge = calculateTransferCost(CENTRO, POCITOS, [0]);
        const withSurcharge = calculateTransferCost(CENTRO, POCITOS, [0, 15, 5]);
        expect(withSurcharge).toBeCloseTo(withoutSurcharge * 1.15, 2);
    });

    it('uses PRICE_PER_METER constant in the formula', () => {
        const cost = calculateTransferCost(CENTRO, POCITOS, [0]);
        const distanceOnly = cost / PRICE_PER_METER;
        expect(distanceOnly).toBeGreaterThan(3000);
        expect(distanceOnly).toBeLessThan(5000);
    });

    it('rejects identical origin and destination', () => {
        expect(() => calculateTransferCost(CENTRO, CENTRO, [0])).toThrow(
            'Origin and destination must be different locations.'
        );
    });
});
