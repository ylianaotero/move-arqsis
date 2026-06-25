import { describe, expect, it } from 'vitest';

import { CompleteTransfer } from '../../../src/application/CompleteTransfer';
import { TransferStatus } from '../../../src/domain/Transfer';
import {
    TransfersConflictError,
    TransfersNotFoundError,
    TransfersValidationError,
} from '../../../src/domain/errors';
import { InMemoryTransferRepository } from '../../../src/infrastructure/InMemoryTransferRepository';
import { InMemoryVehicleRepository } from '../../../src/infrastructure/InMemoryVehicleRepository';
import { sampleTransfer } from '../../shared/transferRepository.contract';
import { noopEventPublisher } from '../../doubles/noopEventPublisher';

const SCHEDULED_AT = new Date('2026-06-15T14:00:00.000Z');
const COMPLETED_AT = new Date('2026-06-16T12:00:00.000Z');

const defaultVehicle = {
    id: 'van-1',
    licensePlate: 'ABC1234',
    type: 'van',
    capacity: 500,
    available: false,
    gpsDeviceId: 'gps-1',
    customCharacteristics: {},
    createdAt: new Date('2026-06-01T10:00:00.000Z'),
    updatedAt: new Date('2026-06-16T11:00:00.000Z'),
};

function inProgressTransfer(overrides: Parameters<typeof sampleTransfer>[0] = {}) {
    return sampleTransfer({
        status: TransferStatus.InProgress,
        vehicleId: 'van-1',
        driverId: 'driver-laura',
        assignedAt: new Date('2026-06-16T10:00:00.000Z'),
        startedAt: new Date('2026-06-16T11:00:00.000Z'),
        scheduledAt: SCHEDULED_AT,
        completedAt: null,
        ...overrides,
    });
}

async function buildUseCase(options: {
    transfers?: ReturnType<typeof sampleTransfer>[];
    vehicles?: typeof defaultVehicle[];
} = {}) {
    const transferRepository = new InMemoryTransferRepository();
    for (const transfer of options.transfers ?? [inProgressTransfer()]) {
        await transferRepository.save(transfer);
    }

    const vehicleRepository = new InMemoryVehicleRepository(options.vehicles ?? [defaultVehicle]);
    const useCase = new CompleteTransfer({
        transferRepository,
        vehicleRepository,
        eventPublisher: noopEventPublisher,
        clock: { now: () => COMPLETED_AT },
    });

    return { useCase, transferRepository, vehicleRepository };
}

describe('CompleteTransfer (F17)', () => {
    it('completes an in-progress transfer and sets completedAt', async () => {
        const { useCase } = await buildUseCase();

        const result = await useCase.execute({
            transferId: 'transfer-1',
            driverId: 'driver-laura',
            vehicleId: 'van-1',
        });

        expect(result.status).toBe(TransferStatus.Completed);
        expect(result.completedAt).toEqual(COMPLETED_AT);
    });

    it('marks the vehicle available again after completion', async () => {
        const { useCase, vehicleRepository } = await buildUseCase();

        await useCase.execute({
            transferId: 'transfer-1',
            driverId: 'driver-laura',
            vehicleId: 'van-1',
        });

        const vehicle = await vehicleRepository.findById('van-1');
        expect(vehicle?.available).toBe(true);
        expect(vehicle?.updatedAt).toEqual(COMPLETED_AT);
    });

    it('completes the transfer when the vehicle no longer exists', async () => {
        const { useCase } = await buildUseCase({ vehicles: [] });

        const result = await useCase.execute({
            transferId: 'transfer-1',
            driverId: 'driver-laura',
            vehicleId: 'van-1',
        });

        expect(result.status).toBe(TransferStatus.Completed);
    });

    it('is idempotent when already completed for the same driver and vehicle', async () => {
        const { useCase } = await buildUseCase({
            transfers: [
                inProgressTransfer({
                    status: TransferStatus.Completed,
                    completedAt: COMPLETED_AT,
                }),
            ],
        });

        const result = await useCase.execute({
            transferId: 'transfer-1',
            driverId: 'driver-laura',
            vehicleId: 'van-1',
        });

        expect(result.status).toBe(TransferStatus.Completed);
        expect(result.completedAt).toEqual(COMPLETED_AT);
    });

    it('rejects when driver does not match assignment', async () => {
        const { useCase } = await buildUseCase();

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                driverId: 'other-driver',
                vehicleId: 'van-1',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects when vehicle does not match assignment', async () => {
        const { useCase } = await buildUseCase();

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                driverId: 'driver-laura',
                vehicleId: 'other-van',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects when transfer is not in progress', async () => {
        const { useCase } = await buildUseCase({
            transfers: [
                sampleTransfer({
                    status: TransferStatus.Assigned,
                    vehicleId: 'van-1',
                    driverId: 'driver-laura',
                    assignedAt: new Date(),
                }),
            ],
        });

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                driverId: 'driver-laura',
                vehicleId: 'van-1',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects empty vehicleId', async () => {
        const { useCase } = await buildUseCase();

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                driverId: 'driver-laura',
                vehicleId: '  ',
            })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('rejects when transfer does not exist', async () => {
        const { useCase } = await buildUseCase({ transfers: [] });

        await expect(
            useCase.execute({
                transferId: 'missing',
                driverId: 'driver-laura',
                vehicleId: 'van-1',
            })
        ).rejects.toBeInstanceOf(TransfersNotFoundError);
    });
});
