import type { TransferRepository } from '../application/ports/TransferRepository';
import { ACTIVE_TRANSFER_STATUS_SET } from '../domain/activeTransfers';
import { TransferStatus, type Transfer } from '../domain/Transfer';

import type { TransferQueryFilter, TransferQueryPage } from '../application/ports/TransferQueryFilter';
import { buildQueryPage, slicePage } from '@move/shared/application';
import { compareActiveTransferMonitorOrder } from '../domain/transferQuery';
import { matchesTransferQueryFilter } from './transferQueryMatching';

function sameSchedule(left: Date, right: Date): boolean {
    return left.getTime() === right.getTime();
}

// In-memory implementation of the transfer repository, for tests and initial development.
export class InMemoryTransferRepository implements TransferRepository {
    private readonly transfers = new Map<string, Transfer>();

    async save(transfer: Transfer): Promise<void> {
        this.transfers.set(transfer.id, transfer);
    }

    async findById(id: string): Promise<Transfer | null> {
        return this.transfers.get(id) ?? null;
    }

    async findByBookingId(bookingId: string): Promise<Transfer | null> {
        return Array.from(this.transfers.values()).find((t) => t.bookingId === bookingId) ?? null;
    }

    async list(): Promise<Transfer[]> {
        return Array.from(this.transfers.values()).sort(
            (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
        );
    }

    async query(filter: TransferQueryFilter): Promise<TransferQueryPage> {
        const filtered = Array.from(this.transfers.values())
            .filter((transfer) => matchesTransferQueryFilter(transfer, filter))
            .sort(compareActiveTransferMonitorOrder);

        return buildQueryPage(
            slicePage(filtered, filter.page, filter.pageSize),
            filter.page,
            filter.pageSize,
            filtered.length
        );
    }

    async findScheduleConflicts(
        resource: 'vehicle' | 'driver',
        resourceId: string,
        scheduledAt: Date,
        excludeTransferId?: string
    ): Promise<Transfer[]> {
        return Array.from(this.transfers.values()).filter((transfer) => {
            const assignedResourceId =
                resource === 'vehicle' ? transfer.vehicleId : transfer.driverId;
            return (
                assignedResourceId === resourceId &&
                transfer.id !== excludeTransferId &&
                ACTIVE_TRANSFER_STATUS_SET.has(transfer.status) &&
                sameSchedule(transfer.scheduledAt, scheduledAt)
            );
        });
    }
}
