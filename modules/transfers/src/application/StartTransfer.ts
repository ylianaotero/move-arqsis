import type { Clock, EventPublisher } from '@move/shared/application';
import { TRANSFER_STARTED } from '@move/shared/domain';

import {
    TransfersConflictError,
    TransfersNotFoundError,
    TransfersValidationError,
} from '../domain/errors';
import { TransferStatus, type Transfer } from '../domain/Transfer';
import type { TransferRepository } from './ports/TransferRepository';
import type { VehicleRepository } from './ports/VehicleRepository';

export interface StartTransferInput {
    transferId: string;
    driverId: string;
    vehicleId: string;
}

export interface StartTransferDeps {
    transferRepository: TransferRepository;
    vehicleRepository: VehicleRepository;
    eventPublisher: EventPublisher;
    clock: Clock;
}

/**
 * F13: start an assigned transfer. Verifies the driver and vehicle match the assignment and
 * re-checks schedule conflicts for both before moving to in_progress.
 */
export class StartTransfer {
    constructor(private readonly deps: StartTransferDeps) {}

    async execute(input: StartTransferInput): Promise<Transfer> {
        const transferId = input.transferId?.trim();
        const driverId = input.driverId?.trim();
        const vehicleId = input.vehicleId?.trim();

        const errors: string[] = [];
        if (!transferId) {
            errors.push('transferId is required.');
        }
        if (!driverId) {
            errors.push('driverId is required.');
        }
        if (!vehicleId) {
            errors.push('vehicleId is required.');
        }
        if (errors.length > 0) {
            throw new TransfersValidationError(errors);
        }

        const transfer = await this.deps.transferRepository.findById(transferId!);
        if (!transfer) {
            throw new TransfersNotFoundError('Transfer does not exist.');
        }

        if (transfer.status === TransferStatus.InProgress) {
            if (transfer.driverId === driverId && transfer.vehicleId === vehicleId) {
                return transfer;
            }
            throw new TransfersConflictError(
                'Transfer is already in progress for another driver or vehicle.'
            );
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

        if (transfer.vehicleId !== vehicleId) {
            throw new TransfersConflictError('Vehicle does not match the assigned vehicle.');
        }

        const vehicleConflicts = await this.deps.transferRepository.findScheduleConflicts(
            'vehicle',
            transfer.vehicleId,
            transfer.scheduledAt,
            transfer.id
        );
        if (vehicleConflicts.length > 0) {
            throw new TransfersConflictError(
                'Vehicle is already assigned to another transfer at this time.'
            );
        }

        const driverConflicts = await this.deps.transferRepository.findScheduleConflicts(
            'driver',
            transfer.driverId,
            transfer.scheduledAt,
            transfer.id
        );
        if (driverConflicts.length > 0) {
            throw new TransfersConflictError(
                'Driver is already assigned to another transfer at this time.'
            );
        }

        const startedAt = this.deps.clock.now();
        const started: Transfer = {
            ...transfer,
            status: TransferStatus.InProgress,
            startedAt,
        };
        await this.deps.transferRepository.save(started);

        const vehicle = await this.deps.vehicleRepository.findById(transfer.vehicleId);
        if (vehicle) {
            const categoryIds = [
                ...new Set(started.goods.map((good) => good.categoryId)),
            ];
            try {
                await this.deps.eventPublisher.publish({
                    topic: TRANSFER_STARTED,
                    payload: {
                        transferId: started.id,
                        vehicleId: started.vehicleId!,
                        driverId: started.driverId!,
                        gpsDeviceId: vehicle.gpsDeviceId,
                        categoryIds,
                        generatesAlerts: started.generatesAlerts,
                        startedAt: startedAt.toISOString(),
                    },
                    occurredAt: startedAt,
                });
            } catch (error) {
                console.error('[transfers] failed to publish transfers.started', error);
            }
        }

        return started;
    }
}
