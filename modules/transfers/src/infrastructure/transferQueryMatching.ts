import type { TransferQueryFilter } from '../application/ports/TransferQueryFilter';
import { ACTIVE_TRANSFER_STATUS_SET } from '../domain/activeTransfers';
import type { Transfer } from '../domain/Transfer';

export function matchesTransferQueryFilter(transfer: Transfer, filter: TransferQueryFilter): boolean {
    if (filter.active === true && !ACTIVE_TRANSFER_STATUS_SET.has(transfer.status)) {
        return false;
    }

    if (filter.vehicleId !== undefined && transfer.vehicleId !== filter.vehicleId) {
        return false;
    }

    if (filter.driverId !== undefined && transfer.driverId !== filter.driverId) {
        return false;
    }

    if (
        filter.categoryId !== undefined &&
        !transfer.goods.some((good) => good.categoryId === filter.categoryId)
    ) {
        return false;
    }

    return true;
}
