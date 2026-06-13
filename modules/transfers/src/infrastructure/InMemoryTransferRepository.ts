import type { TransferRepository } from '../application/ports/TransferRepository';
import type { Transfer } from '../domain/Transfer';

// In-memory implementation of the transfer repository, for tests and initial development.
export class InMemoryTransferRepository implements TransferRepository {
    private readonly transfers = new Map<string, Transfer>();

    async save(transfer: Transfer): Promise<void> {
        this.transfers.set(transfer.id, transfer);
    }

    async findByBookingId(bookingId: string): Promise<Transfer | null> {
        return Array.from(this.transfers.values()).find((t) => t.bookingId === bookingId) ?? null;
    }

    async list(): Promise<Transfer[]> {
        return Array.from(this.transfers.values()).sort(
            (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
        );
    }
}
