import type { EventSubscriber } from '@move/shared/application';
import { TRANSFER_ASSIGNED, type TransferAssignedPayload } from '@move/shared/domain';

import type { AssignedResourcesProjection } from './assignedResourcesProjection';

export function registerTransferAssignedHandler(
    subscriber: EventSubscriber,
    projection: AssignedResourcesProjection
): void {
    subscriber.subscribe<TransferAssignedPayload>(TRANSFER_ASSIGNED, async (event) => {
        const { bookingId, vehicleId, driverId, assignedAt } = event.payload;
        projection.set(bookingId, { vehicleId, driverId, assignedAt });
    });
}
