import type { Transfer } from '../../domain/Transfer';

import type { TransferQueryFilter, TransferQueryPage } from './TransferQueryFilter';

export type { TransferQueryFilter, TransferQueryPage } from './TransferQueryFilter';

export type ScheduleConflictResource = 'vehicle' | 'driver';

export interface TransferRepository {
    save(transfer: Transfer): Promise<void>;
    findById(id: string): Promise<Transfer | null>;
    findByBookingId(bookingId: string): Promise<Transfer | null>;
    list(): Promise<Transfer[]>;
    query(filter: TransferQueryFilter): Promise<TransferQueryPage>;
    findScheduleConflicts(
        resource: ScheduleConflictResource,
        resourceId: string,
        scheduledAt: Date,
        excludeTransferId?: string
    ): Promise<Transfer[]>;
}
