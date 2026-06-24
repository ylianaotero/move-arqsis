import { describe, expect, it } from 'vitest';

import type { BookingCategorySnapshot } from '@move/shared/domain';

import { validateVehicleForBookingCategories, validateVehicleForTransfer } from '../../../src/domain/vehicleCategoryRules';
import type { Vehicle } from '../../../src/domain/Vehicle';

function vehicle(overrides: Partial<Vehicle> = {}): Vehicle {
    return {
        id: 'van-1',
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

function category(
    overrides: Partial<BookingCategorySnapshot> = {}
): BookingCategorySnapshot {
    return {
        categoryId: '56',
        requiresRefrigeration: false,
        allowedVehicleTypes: [],
        generatesAlerts: false,
        ...overrides,
    };
}

describe('validateVehicleForBookingCategories', () => {
    it('requires refrigerated vehicle when any category demands it', () => {
        const errors = validateVehicleForBookingCategories(
            [category({ requiresRefrigeration: true })],
            vehicle()
        );

        expect(errors).toContain('Vehicle must be refrigerated for this transfer.');
    });

    it('accepts refrigerated vehicle when required', () => {
        const errors = validateVehicleForBookingCategories(
            [category({ requiresRefrigeration: true })],
            vehicle({ customCharacteristics: { refrigerated: 'true' } })
        );

        expect(errors).toHaveLength(0);
    });

    it('uses vehicle type hierarchy when categories conflict (van wins over auto)', () => {
        const errors = validateVehicleForBookingCategories(
            [
                category({ allowedVehicleTypes: ['auto'] }),
                category({ allowedVehicleTypes: ['van'] }),
            ],
            vehicle({ type: 'auto' })
        );

        expect(errors.some((error) => error.includes('minimum required type'))).toBe(true);
    });

    it('accepts van or truck when hierarchy requires van', () => {
        expect(
            validateVehicleForBookingCategories(
                [category({ allowedVehicleTypes: ['auto'] }), category({ allowedVehicleTypes: ['van'] })],
                vehicle({ type: 'van' })
            )
        ).toHaveLength(0);

        expect(
            validateVehicleForBookingCategories(
                [category({ allowedVehicleTypes: ['van'] })],
                vehicle({ type: 'truck' })
            )
        ).toHaveLength(0);
    });

    it('ignores categories without allowedVehicleTypes restriction', () => {
        const errors = validateVehicleForBookingCategories(
            [category(), category({ allowedVehicleTypes: ['van'] })],
            vehicle({ type: 'auto' })
        );

        expect(errors.some((error) => error.includes('minimum required type'))).toBe(true);
    });
});

describe('validateVehicleForTransfer', () => {
    it('rejects auto when load alone requires van and F8 has no type restriction', () => {
        const errors = validateVehicleForTransfer(
            [category()],
            [{ description: 'heavy', size: 20, categoryId: '56' }],
            vehicle({ type: 'auto' })
        );

        expect(errors.some((e) => e.includes('goods load (20)'))).toBe(true);
    });

    it('uses max rank when F8 requires truck and load requires van', () => {
        const errors = validateVehicleForTransfer(
            [category({ allowedVehicleTypes: ['truck'] })],
            [{ description: 'medium', size: 15, categoryId: '56' }],
            vehicle({ type: 'van' })
        );

        expect(errors.some((e) => e.includes('minimum required type'))).toBe(true);
    });

    it('accepts truck when load requires truck and categories are empty', () => {
        const errors = validateVehicleForTransfer(
            [category()],
            [{ description: 'bulk', size: 50, categoryId: '56' }],
            vehicle({ type: 'truck' })
        );

        expect(errors).toHaveLength(0);
    });
});
