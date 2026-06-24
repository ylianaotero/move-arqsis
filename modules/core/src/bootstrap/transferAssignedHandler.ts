import type { EventSubscriber } from '@move/shared/application';
import { TRANSFER_ASSIGNED, type TransferAssignedPayload } from '@move/shared/domain';

import type { AssignedResourcesStore } from '@move/bookings';

export function registerTransferAssignedHandler(
    subscriber: EventSubscriber,
    store: AssignedResourcesStore
): void {
    subscriber.subscribe<TransferAssignedPayload>(TRANSFER_ASSIGNED, async (event) => {
        const { bookingId, transferId, vehicleId, driverId, assignedAt } = event.payload;
        await store.set(bookingId, {
            transferId,
            vehicleId,
            driverId,
            assignedAt: new Date(assignedAt),
        });
    });
}
