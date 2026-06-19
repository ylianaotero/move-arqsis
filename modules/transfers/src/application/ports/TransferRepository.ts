import type { Transfer } from '../../domain/Transfer';

export interface TransferRepository {
    save(transfer: Transfer): Promise<void>;
    findById(id: string): Promise<Transfer | null>;
    findByBookingId(bookingId: string): Promise<Transfer | null>;
    list(): Promise<Transfer[]>;
    findScheduleConflicts(
        vehicleId: string,
        scheduledAt: Date,
        excludeTransferId?: string
    ): Promise<Transfer[]>;
}
