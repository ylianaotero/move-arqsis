import type { BookingCategorySnapshot, CategoryRule } from '@move/shared/domain';

import type { BookingCategorySnapshotProvider } from '@move/bookings';

interface CategoryRuleReader {
    findCategoryRule(categoryId: string): Promise<CategoryRule | null>;
}

export function createBookingCategorySnapshotProvider(
    catalogReader: CategoryRuleReader
): BookingCategorySnapshotProvider {
    return {
        async snapshotsForCategoryIds(categoryIds) {
            const uniqueIds = [...new Set(categoryIds.map((id) => id.trim()).filter(Boolean))];
            const snapshots: BookingCategorySnapshot[] = [];

            for (const categoryId of uniqueIds) {
                const rule = await catalogReader.findCategoryRule(categoryId);
                snapshots.push(toSnapshot(categoryId, rule));
            }

            return snapshots;
        },
    };
}

function toSnapshot(categoryId: string, rule: CategoryRule | null): BookingCategorySnapshot {
    return {
        categoryId,
        requiresRefrigeration: rule?.requiresRefrigeration ?? false,
        allowedVehicleTypes: rule?.allowedVehicleTypes ?? [],
        generatesAlerts: rule?.generatesAlerts ?? false,
    };
}
