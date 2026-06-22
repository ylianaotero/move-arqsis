import type { CategoryRule } from '@move/shared/domain';

import type { BookingAlertPolicy } from '@move/bookings';

interface CategoryRuleReader {
    findCategoryRule(categoryId: string): Promise<CategoryRule | null>;
}

export function createBookingAlertPolicy(catalogReader: CategoryRuleReader): BookingAlertPolicy {
    return {
        async bookingGeneratesAlerts(categoryIds) {
            for (const categoryId of categoryIds) {
                const rule = await catalogReader.findCategoryRule(categoryId);
                if (rule?.generatesAlerts) {
                    return true;
                }
            }
            return false;
        },
    };
}
