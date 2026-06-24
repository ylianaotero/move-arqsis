import { describe, expect, it } from 'vitest';

import { InMemoryAssignedResourcesStore } from '../../src/infrastructure/InMemoryAssignedResourcesStore';

describe('InMemoryAssignedResourcesStore', () => {
    it('stores and retrieves assigned resources for a booking', async () => {
        const store = new InMemoryAssignedResourcesStore();
        const assignedAt = new Date('2026-06-16T10:00:00.000Z');

        await store.set('booking-1', {
            transferId: 'transfer-1',
            vehicleId: 'van-1',
            driverId: 'driver-laura',
            assignedAt,
        });

        await expect(store.get('booking-1')).resolves.toEqual({
            transferId: 'transfer-1',
            vehicleId: 'van-1',
            driverId: 'driver-laura',
            assignedAt,
        });
        await expect(store.get('booking-missing')).resolves.toBeNull();
    });
});
