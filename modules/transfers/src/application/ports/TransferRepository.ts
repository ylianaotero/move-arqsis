import type { Transfer } from '../../domain/Transfer';

export interface TransferRepository {
    save(transfer: Transfer): Promise<void>;
    findByBookingId(bookingId: string): Promise<Transfer | null>;
    list(): Promise<Transfer[]>;
}
