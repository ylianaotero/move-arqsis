import { TRANSFER_ASSIGNED } from '@move/shared/domain';
import { InMemoryEventBus } from '@move/shared/infrastructure';
import { describe, expect, it } from 'vitest';

import { AssignedResourcesProjection } from '../../src/bootstrap/assignedResourcesProjection';
import { registerTransferAssignedHandler } from '../../src/bootstrap/transferAssignedHandler';

describe('transferAssignedHandler', () => {
    it('projects assigned resources onto the booking read model', async () => {
        const bus = new InMemoryEventBus();
        const projection = new AssignedResourcesProjection();
        registerTransferAssignedHandler(bus, projection);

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

        expect(projection.get('booking-1')).toEqual({
            vehicleId: 'van-1',
            driverId: 'driver-laura',
            assignedAt: '2026-06-16T10:00:00.000Z',
        });
    });
});
