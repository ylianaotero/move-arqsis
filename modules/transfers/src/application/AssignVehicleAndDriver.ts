import type { Clock, EventPublisher } from '@move/shared/application';
import { Role, TRANSFER_ASSIGNED } from '@move/shared/domain';

import {
    TransfersConflictError,
    TransfersNotFoundError,
    TransfersValidationError,
} from '../domain/errors';
import { TransferStatus, totalGoodsLoad, type Transfer } from '../domain/Transfer';
import { validateVehicleForTransfer } from '../domain/vehicleCategoryRules';
import type { AssignableDriverLookup } from './ports/AssignableDriverLookup';
import type { TransferRepository } from './ports/TransferRepository';
import type { VehicleRepository } from './ports/VehicleRepository';

export interface AssignVehicleAndDriverInput {
    transferId: string;
    vehicleId: string;
    driverId: string;
}

export interface AssignVehicleAndDriverDeps {
    transferRepository: TransferRepository;
    vehicleRepository: VehicleRepository;
    assignableDriverLookup: AssignableDriverLookup;
    eventPublisher: EventPublisher;
    clock: Clock;
}

/**
 * F12: assign vehicle and driver to the transfer that fulfils a reservation. Validates vehicle
 * capacity, driver identity (users DB), and schedule conflicts for both resources. Runs entirely
 * in transfers; publishes transfers.assigned so core can project assignedResources for F7.
 */
export class AssignVehicleAndDriver {
    constructor(private readonly deps: AssignVehicleAndDriverDeps) {}

    async execute(input: AssignVehicleAndDriverInput): Promise<Transfer> {
        const transferId = input.transferId?.trim();
        const vehicleId = input.vehicleId?.trim();
        const driverId = input.driverId?.trim();

        const errors: string[] = [];
        if (!transferId) {
            errors.push('transferId is required.');
        }
        if (!vehicleId) {
            errors.push('vehicleId is required.');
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
        if (transfer.status !== TransferStatus.Requested) {
            throw new TransfersConflictError('Transfer is not pending assignment.');
        }

        const vehicle = await this.deps.vehicleRepository.findById(vehicleId!);
        if (!vehicle) {
            throw new TransfersNotFoundError('Vehicle does not exist.');
        }
        if (!vehicle.available) {
            throw new TransfersConflictError('Vehicle is not available.');
        }

        const requiredLoad = totalGoodsLoad(transfer.goods);
        if (requiredLoad > vehicle.capacity) {
            throw new TransfersValidationError([
                `Vehicle capacity (${vehicle.capacity}) is insufficient for goods load (${requiredLoad}).`,
            ]);
        }

        const categoryRuleErrors = validateVehicleForTransfer(
            transfer.categories,
            transfer.goods,
            vehicle
        );
        if (categoryRuleErrors.length > 0) {
            throw new TransfersValidationError(categoryRuleErrors);
        }

        const driver = await this.deps.assignableDriverLookup.findById(driverId!);
        if (!driver) {
            throw new TransfersNotFoundError('Driver does not exist.');
        }
        if (driver.role !== Role.Driver) {
            throw new TransfersValidationError(['Driver must have the Driver role.']);
        }
        if (!driver.isActive) {
            throw new TransfersConflictError('Driver is not active.');
        }

        const vehicleConflicts = await this.deps.transferRepository.findScheduleConflicts(
            'vehicle',
            vehicleId!,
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
            driverId!,
            transfer.scheduledAt,
            transfer.id
        );
        if (driverConflicts.length > 0) {
            throw new TransfersConflictError(
                'Driver is already assigned to another transfer at this time.'
            );
        }

        const assignedAt = this.deps.clock.now();
        const assigned: Transfer = {
            ...transfer,
            vehicleId: vehicleId!,
            driverId: driverId!,
            assignedAt,
            status: TransferStatus.Assigned,
        };
        await this.deps.transferRepository.save(assigned);

        await this.deps.vehicleRepository.save({
            ...vehicle,
            available: false,
            updatedAt: assignedAt,
        });

        try {
            await this.deps.eventPublisher.publish({
                topic: TRANSFER_ASSIGNED,
                payload: {
                    transferId: assigned.id,
                    bookingId: assigned.bookingId,
                    vehicleId: vehicleId!,
                    driverId: driverId!,
                    scheduledAt: assigned.scheduledAt.toISOString(),
                    assignedAt: assignedAt.toISOString(),
                },
                occurredAt: assignedAt,
            });
        } catch (error) {
            console.error('[transfers] failed to publish transfers.assigned', error);
        }

        return assigned;
    }
}
