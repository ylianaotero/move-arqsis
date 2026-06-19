import type { Clock } from '@move/shared/application';

import {
    TransfersConflictError,
    TransfersNotFoundError,
    TransfersValidationError,
} from '../domain/errors';
import { TransferStatus, type Transfer } from '../domain/Transfer';
import type { TransferRepository } from './ports/TransferRepository';

export interface StartTransferInput {
    transferId: string;
    driverId: string;
}

export interface StartTransferDeps {
    transferRepository: TransferRepository;
    clock: Clock;
}

/**
 * F13: start an assigned transfer. Verifies the driver matches the assignment and re-checks
 * schedule conflicts before moving to in_progress.
 */
export class StartTransfer {
    constructor(private readonly deps: StartTransferDeps) {}

    async execute(input: StartTransferInput): Promise<Transfer> {
        const transferId = input.transferId?.trim();
        const driverId = input.driverId?.trim();

        const errors: string[] = [];
        if (!transferId) {
            errors.push('transferId is required.');
        }
        if (!driverId) {
            errors.push('driverId is required.');
        }
        if (errors.length > 0) {
            throw new TransfersValidationError(errors);
        }

        const transfer = await this.deps.transferRepository.findById(transferId!);
        if (!transfer) {
            throw new TransfersNotFoundError('Transfer does not exist.');
        }

        if (transfer.status === TransferStatus.InProgress) {
            if (transfer.driverId === driverId) {
                return transfer;
            }
            throw new TransfersConflictError('Transfer is already in progress for another driver.');
        }

        if (transfer.status !== TransferStatus.Assigned) {
            throw new TransfersConflictError('Transfer is not ready to start.');
        }

        if (!transfer.vehicleId || !transfer.driverId) {
            throw new TransfersConflictError('Transfer has no vehicle or driver assigned.');
        }

        if (transfer.driverId !== driverId) {
            throw new TransfersConflictError('Driver does not match the assigned driver.');
        }

        const conflicts = await this.deps.transferRepository.findScheduleConflicts(
            transfer.vehicleId,
            transfer.scheduledAt,
            transfer.id
        );
        if (conflicts.length > 0) {
            throw new TransfersConflictError(
                'Vehicle is already assigned to another transfer at this time.'
            );
        }

        const startedAt = this.deps.clock.now();
        const started: Transfer = {
            ...transfer,
            status: TransferStatus.InProgress,
            startedAt,
        };
        await this.deps.transferRepository.save(started);
        return started;
    }
}
