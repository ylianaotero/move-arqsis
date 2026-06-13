import { describe, expect, it, vi } from 'vitest';
import type { CompanyPreRegistrationRepository, PreRegisteredGood } from '@move/catalog';

import { createPreRegisteredGoodsProvider } from '../../src/bootstrap/preRegisteredGoodsProvider';

function fullGood(overrides: Partial<PreRegisteredGood> = {}): PreRegisteredGood {
    const now = new Date('2026-01-01T12:00:00Z');
    return {
        id: 'good-1',
        companyId: 'company-1',
        description: 'Monitor HP',
        categoryId: '56',
        value: 500,
        size: 2,
        origin: 'Depósito central',
        destination: 'Pocitos',
        createdAt: now,
        updatedAt: now,
        ...overrides,
    };
}

function fakeRepository(findGood: CompanyPreRegistrationRepository['findGood']): CompanyPreRegistrationRepository {
    return {
        findGood,
        list: async () => ({ companyId: '', goods: [] }),
        saveGood: async () => {},
        deleteGood: async () => false,
    };
}

describe('createPreRegisteredGoodsProvider', () => {
    it('maps a found good to the minimal shape the bookings module needs', async () => {
        const provider = createPreRegisteredGoodsProvider(fakeRepository(async () => fullGood()));

        await expect(provider.findById('company-1', 'good-1')).resolves.toEqual({
            id: 'good-1',
            companyId: 'company-1',
            description: 'Monitor HP',
            categoryId: '56',
            value: 500,
            size: 2,
        });
    });

    it('preserves null value and size', async () => {
        const provider = createPreRegisteredGoodsProvider(
            fakeRepository(async () => fullGood({ value: null, size: null }))
        );

        await expect(provider.findById('company-1', 'good-1')).resolves.toMatchObject({
            value: null,
            size: null,
        });
    });

    it('returns null when the good does not exist', async () => {
        const provider = createPreRegisteredGoodsProvider(fakeRepository(async () => null));

        await expect(provider.findById('company-1', 'missing')).resolves.toBeNull();
    });

    it('forwards the company id and good id to the repository', async () => {
        const findGood = vi.fn(async () => null);
        const provider = createPreRegisteredGoodsProvider(fakeRepository(findGood));

        await provider.findById('company-9', 'good-9');

        expect(findGood).toHaveBeenCalledWith('company-9', 'good-9');
    });
});
