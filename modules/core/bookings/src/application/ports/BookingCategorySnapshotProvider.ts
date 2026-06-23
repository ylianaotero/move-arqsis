import type { BookingCategorySnapshot } from '@move/shared/domain';

/** Resolves F8 category rule snapshots when publishing bookings.created (implemented in core against catalog). */
export interface BookingCategorySnapshotProvider {
    snapshotsForCategoryIds(categoryIds: readonly string[]): Promise<BookingCategorySnapshot[]>;
}
