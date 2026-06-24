import { describe, expect, it } from 'vitest';

import { requiredVehicleTypeRankFromLoad, validateVehicleTypeForLoad } from '../../../src/domain/vehicleLoadTypeRules';
import type { Vehicle } from '../../../src/domain/Vehicle';

function vehicle(overrides: Partial<Vehicle> = {}): Vehicle {
    return {
        id: 'v-1',
        licensePlate: 'ABC1234',
        type: 'van',
        capacity: 500,
        available: true,
        gpsDeviceId: 'gps-1',
        customCharacteristics: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        ...overrides,
    };
}

describe('requiredVehicleTypeRankFromLoad', () => {
    it('returns null for load up to 10', () => {
        expect(requiredVehicleTypeRankFromLoad(10)).toBeNull();
        expect(requiredVehicleTypeRankFromLoad(1)).toBeNull();
    });

    it('requires van for load 11 through 40', () => {
        expect(requiredVehicleTypeRankFromLoad(11)).toBe(2);
        expect(requiredVehicleTypeRankFromLoad(40)).toBe(2);
    });

    it('requires truck for load above 40', () => {
        expect(requiredVehicleTypeRankFromLoad(41)).toBe(3);
    });
});

describe('validateVehicleTypeForLoad', () => {
    it('rejects auto when load requires van', () => {
        const errors = validateVehicleTypeForLoad(15, vehicle({ type: 'auto' }));

        expect(errors).toHaveLength(1);
        expect(errors[0]).toContain('goods load (15)');
    });

    it('accepts van when load requires van', () => {
        expect(validateVehicleTypeForLoad(15, vehicle({ type: 'van' }))).toHaveLength(0);
    });

    it('rejects van when load requires truck', () => {
        const errors = validateVehicleTypeForLoad(50, vehicle({ type: 'van' }));

        expect(errors[0]).toContain('goods load (50)');
    });
});
