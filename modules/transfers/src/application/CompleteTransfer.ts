import type { Clock, EventPublisher } from '@move/shared/application';
import { TRANSFER_COMPLETED } from '@move/shared/domain';

import {
    TransfersConflictError,
    TransfersNotFoundError,
    TransfersValidationError,
} from '../domain/errors';
import { TransferStatus, type Transfer } from '../domain/Transfer';
import type { TransferRepository } from './ports/TransferRepository';
import type { VehicleRepository } from './ports/VehicleRepository';

export interface CompleteTransferInput {
    transferId: string;
    driverId: string;
    vehicleId: string;
}

export interface CompleteTransferDeps {
    transferRepository: TransferRepository;
    vehicleRepository: VehicleRepository;
    eventPublisher: EventPublisher;
    clock: Clock;
}

/**
 * F17: complete an in-progress transfer. Verifies driver and vehicle match the assignment,
 * sets completedAt and marks the vehicle available again.
 */
export class CompleteTransfer {
    constructor(private readonly deps: CompleteTransferDeps) {}

    async execute(input: CompleteTransferInput): Promise<Transfer> {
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

        if (transfer.status === TransferStatus.Completed) {
            if (transfer.driverId === driverId && transfer.vehicleId === vehicleId) {
                return transfer;
            }
            throw new TransfersConflictError(
                'Transfer is already completed for another driver or vehicle.'
            );
        }

        if (transfer.status !== TransferStatus.InProgress) {
            throw new TransfersConflictError('Transfer is not ready to complete.');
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

        const completedAt = this.deps.clock.now();
        const completed: Transfer = {
            ...transfer,
            status: TransferStatus.Completed,
            completedAt,
        };
        await this.deps.transferRepository.save(completed);

        const vehicle = await this.deps.vehicleRepository.findById(transfer.vehicleId);
        if (vehicle) {
            await this.deps.vehicleRepository.save({
                ...vehicle,
                available: true,
                updatedAt: completedAt,
            });

            try {
                await this.deps.eventPublisher.publish({
                    topic: TRANSFER_COMPLETED,
                    payload: {
                        transferId: completed.id,
                        vehicleId: completed.vehicleId!,
                        gpsDeviceId: vehicle.gpsDeviceId,
                        completedAt: completedAt.toISOString(),
                    },
                    occurredAt: completedAt,
                });
            } catch (error) {
                console.error('[transfers] failed to publish transfers.completed', error);
            }
        }

        return completed;
    }
}
