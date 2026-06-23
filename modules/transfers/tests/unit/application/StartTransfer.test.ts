import { describe, expect, it } from 'vitest';

import { StartTransfer } from '../../../src/application/StartTransfer';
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
const STARTED_AT = new Date('2026-06-16T11:00:00.000Z');

function assignedTransfer(overrides: Parameters<typeof sampleTransfer>[0] = {}) {
    return sampleTransfer({
        status: TransferStatus.Assigned,
        vehicleId: 'van-1',
        driverId: 'driver-laura',
        assignedAt: new Date('2026-06-16T10:00:00.000Z'),
        scheduledAt: SCHEDULED_AT,
        startedAt: null,
        ...overrides,
    });
}

async function buildUseCase(transfers: ReturnType<typeof sampleTransfer>[] = [assignedTransfer()]) {
    const transferRepository = new InMemoryTransferRepository();
    for (const transfer of transfers) {
        await transferRepository.save(transfer);
    }
    const vehicleRepository = new InMemoryVehicleRepository([
        {
            id: 'van-1',
            licensePlate: 'ABC1234',
            type: 'van',
            capacity: 500,
            available: false,
            gpsDeviceId: 'gps-1',
            customCharacteristics: {},
            createdAt: new Date('2026-06-01T10:00:00.000Z'),
            updatedAt: new Date('2026-06-16T10:00:00.000Z'),
        },
    ]);
    const useCase = new StartTransfer({
        transferRepository,
        vehicleRepository,
        eventPublisher: noopEventPublisher,
        clock: { now: () => STARTED_AT },
    });
    return { useCase, transferRepository };
}

describe('StartTransfer (F13)', () => {
    it('starts an assigned transfer and sets startedAt', async () => {
        const { useCase } = await buildUseCase();

        const result = await useCase.execute({
            transferId: 'transfer-1',
            driverId: 'driver-laura',
            vehicleId: 'van-1',
        });

        expect(result.status).toBe(TransferStatus.InProgress);
        expect(result.startedAt).toEqual(STARTED_AT);
        expect(result.vehicleId).toBe('van-1');
    });

    it('is idempotent when already in progress for the same driver and vehicle', async () => {
        const { useCase } = await buildUseCase([
            assignedTransfer({
                status: TransferStatus.InProgress,
                startedAt: STARTED_AT,
            }),
        ]);

        const result = await useCase.execute({
            transferId: 'transfer-1',
            driverId: 'driver-laura',
            vehicleId: 'van-1',
        });

        expect(result.status).toBe(TransferStatus.InProgress);
        expect(result.startedAt).toEqual(STARTED_AT);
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

    it('rejects when transfer is not assigned', async () => {
        const { useCase } = await buildUseCase([sampleTransfer()]);

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                driverId: 'driver-laura',
                vehicleId: 'van-1',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects schedule conflict at start time for vehicle', async () => {
        const { useCase } = await buildUseCase([
            assignedTransfer({ id: 't1', bookingId: 'booking-1' }),
            assignedTransfer({
                id: 't2',
                bookingId: 'booking-2',
                status: TransferStatus.InProgress,
                startedAt: new Date(),
            }),
        ]);

        await expect(
            useCase.execute({
                transferId: 't1',
                driverId: 'driver-laura',
                vehicleId: 'van-1',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects schedule conflict at start time for driver', async () => {
        const { useCase } = await buildUseCase([
            assignedTransfer({ id: 't1', bookingId: 'booking-1' }),
            assignedTransfer({
                id: 't2',
                bookingId: 'booking-2',
                vehicleId: 'van-other',
                driverId: 'driver-laura',
                status: TransferStatus.InProgress,
                startedAt: new Date(),
            }),
        ]);

        await expect(
            useCase.execute({
                transferId: 't1',
                driverId: 'driver-laura',
                vehicleId: 'van-1',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects empty driverId', async () => {
        const { useCase } = await buildUseCase();

        await expect(
            useCase.execute({ transferId: 'transfer-1', driverId: '  ', vehicleId: 'van-1' })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('rejects empty vehicleId', async () => {
        const { useCase } = await buildUseCase();

        await expect(
            useCase.execute({ transferId: 'transfer-1', driverId: 'driver-laura', vehicleId: '  ' })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('rejects when transfer does not exist', async () => {
        const { useCase } = await buildUseCase([]);

        await expect(
            useCase.execute({
                transferId: 'missing',
                driverId: 'driver-laura',
                vehicleId: 'van-1',
            })
        ).rejects.toBeInstanceOf(TransfersNotFoundError);
    });
});
