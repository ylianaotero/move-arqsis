import { TRANSFER_ASSIGNED } from '@move/shared/domain';
import { InMemoryEventBus } from '@move/shared/infrastructure';
import { InMemoryAssignedResourcesStore } from '@move/bookings';
import { describe, expect, it } from 'vitest';

import { registerTransferAssignedHandler } from '../../src/bootstrap/transferAssignedHandler';

describe('transferAssignedHandler', () => {
    it('persists assigned resources onto the booking read model', async () => {
        const bus = new InMemoryEventBus();
        const store = new InMemoryAssignedResourcesStore();
        registerTransferAssignedHandler(bus, store);

        await bus.publish({
            topic: TRANSFER_ASSIGNED,
            payload: {
                transferId: 'transfer-1',
                bookingId: 'booking-1',
                vehicleId: 'van-1',
                driverId: 'driver-laura',
                scheduledAt: '2026-06-15T14:00:00.000Z',
                assignedAt: '2026-06-16T10:00:00.000Z',
            },
            occurredAt: new Date(),
        });

        await expect(store.get('booking-1')).resolves.toEqual({
            transferId: 'transfer-1',
            vehicleId: 'van-1',
            driverId: 'driver-laura',
            assignedAt: new Date('2026-06-16T10:00:00.000Z'),
        });
    });
});
