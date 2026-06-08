import type { DomainEvent } from '@move/shared/application';
import { type BookingCreatedPayload } from '@move/shared/domain';

import type { CategoryUsage } from './contracts/CategoryUsage';

/**
 * Handler subscribed to BOOKING_CREATED. It updates catalog's own read model instead of making
 * catalog query the bookings module directly.
 */
export function createCategoryUsageProjectionHandler(
    categoryUsage: CategoryUsage
): (event: DomainEvent<BookingCreatedPayload>) => Promise<void> {
    return async (event) => {
        for (const categoryId of event.payload.categoryIds) {
            await categoryUsage.markUsed(categoryId);
        }
    };
}
