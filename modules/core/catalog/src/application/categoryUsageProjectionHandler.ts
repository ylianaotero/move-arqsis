import type { DomainEvent } from '@move/shared/application';
import { type BookingCreatedPayload } from '@move/shared/domain';

import type { CategoryUsage } from './contracts/CategoryUsage';

/**
 * Handler for BOOKING_CREATED: marks the booking's categories as used in catalog's read model,
 * so catalog tracks usage without querying the bookings module.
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
