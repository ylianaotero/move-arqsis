import { TransferStatus } from './Transfer';

/** Non-finalized transfers with assigned resources (F18 / schedule conflicts). */
export const ACTIVE_TRANSFER_STATUSES: readonly TransferStatus[] = [
    TransferStatus.Assigned,
    TransferStatus.InProgress,
];

export const ACTIVE_TRANSFER_STATUS_SET = new Set<TransferStatus>(ACTIVE_TRANSFER_STATUSES);
