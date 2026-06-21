import type { Transfer } from '../../domain/Transfer';

export type ScheduleConflictResource = 'vehicle' | 'driver';

export interface TransferRepository {
    save(transfer: Transfer): Promise<void>;
    findById(id: string): Promise<Transfer | null>;
    findByBookingId(bookingId: string): Promise<Transfer | null>;
    list(): Promise<Transfer[]>;
    findScheduleConflicts(
        resource: ScheduleConflictResource,
        resourceId: string,
        scheduledAt: Date,
        excludeTransferId?: string
    ): Promise<Transfer[]>;
}
