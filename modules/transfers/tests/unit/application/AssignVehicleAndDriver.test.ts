import { describe, expect, it } from 'vitest';
import { Role } from '@move/shared/domain';

import { AssignVehicleAndDriver } from '../../../src/application/AssignVehicleAndDriver';
import { TransferStatus } from '../../../src/domain/Transfer';
import {
    TransfersConflictError,
    TransfersNotFoundError,
    TransfersValidationError,
} from '../../../src/domain/errors';
import { InMemoryTransferRepository } from '../../../src/infrastructure/InMemoryTransferRepository';
import { InMemoryVehicleRepository } from '../../../src/infrastructure/InMemoryVehicleRepository';
import { createTestAssignableDriverLookup } from '../../shared/assignableDriverFixtures';
import { sampleTransfer } from '../../shared/transferRepository.contract';

const SCHEDULED_AT = new Date('2026-06-15T14:00:00.000Z');

async function buildUseCase(options: {
    transfers?: ReturnType<typeof sampleTransfer>[];
    vehicles?: ConstructorParameters<typeof InMemoryVehicleRepository>[0];
    publish?: () => Promise<void>;
    assignableDriverLookup?: ReturnType<typeof createTestAssignableDriverLookup>;
} = {}) {
    const transferRepository = new InMemoryTransferRepository();
    for (const transfer of options.transfers ?? [sampleTransfer()]) {
        await transferRepository.save(transfer);
    }

    const vehicleRepository = new InMemoryVehicleRepository(options.vehicles ?? []);
    const published: unknown[] = [];
    const useCase = new AssignVehicleAndDriver({
        transferRepository,
        vehicleRepository,
        assignableDriverLookup:
            options.assignableDriverLookup ?? createTestAssignableDriverLookup(),
        eventPublisher: {
            publish: options.publish ?? (async (event) => {
                published.push(event);
            }),
        },
        clock: { now: () => new Date('2026-06-16T10:00:00.000Z') },
    });

    return { useCase, transferRepository, vehicleRepository, published };
}

describe('AssignVehicleAndDriver (F12)', () => {
    it('assigns vehicle and driver to a booking', async () => {
        const { useCase, published } = await buildUseCase({
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 100,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        const result = await useCase.execute({
            transferId: 'transfer-1',
            vehicleId: 'van-1',
            driverId: 'driver-laura',
        });

        expect(result.status).toBe(TransferStatus.Assigned);
        expect(result.vehicleId).toBe('van-1');
        expect(result.driverId).toBe('driver-laura');
        expect(published).toHaveLength(1);
    });

    it('rejects when goods load exceeds vehicle capacity', async () => {
        const { useCase } = await buildUseCase({
            transfers: [
                sampleTransfer({
                    goods: [{ description: 'heavy', size: 200, categoryId: '1' }],
                }),
            ],
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 100,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        await expect(
            useCase.execute({ transferId: 'transfer-1', vehicleId: 'van-1', driverId: 'driver-1' })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('counts missing size as 1 unit per good', async () => {
        const { useCase } = await buildUseCase({
            transfers: [
                sampleTransfer({
                    goods: [
                        { description: 'a', categoryId: '1' },
                        { description: 'b', categoryId: '1' },
                    ],
                }),
            ],
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 2,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        const result = await useCase.execute({
            transferId: 'transfer-1',
            vehicleId: 'van-1',
            driverId: 'driver-1',
        });

        expect(result.status).toBe(TransferStatus.Assigned);
    });

    it('marks the vehicle unavailable after assignment', async () => {
        const { useCase, vehicleRepository } = await buildUseCase({
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 500,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        await useCase.execute({
            transferId: 'transfer-1',
            vehicleId: 'van-1',
            driverId: 'driver-laura',
        });

        const vehicle = await vehicleRepository.findById('van-1');
        expect(vehicle?.available).toBe(false);
    });

    it('rejects schedule conflict for the same vehicle', async () => {
        const { useCase } = await buildUseCase({
            transfers: [
                sampleTransfer({ id: 't1', bookingId: 'booking-1', scheduledAt: SCHEDULED_AT }),
                sampleTransfer({
                    id: 't2',
                    bookingId: 'booking-2',
                    status: TransferStatus.Assigned,
                    vehicleId: 'van-1',
                    driverId: 'driver-other',
                    assignedAt: new Date(),
                    scheduledAt: SCHEDULED_AT,
                }),
            ],
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 500,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        await expect(
            useCase.execute({ transferId: 't1', vehicleId: 'van-1', driverId: 'driver-1' })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects schedule conflict for the same driver', async () => {
        const { useCase } = await buildUseCase({
            transfers: [
                sampleTransfer({ id: 't1', bookingId: 'booking-1', scheduledAt: SCHEDULED_AT }),
                sampleTransfer({
                    id: 't2',
                    bookingId: 'booking-2',
                    status: TransferStatus.Assigned,
                    vehicleId: 'van-other',
                    driverId: 'driver-1',
                    assignedAt: new Date(),
                    scheduledAt: SCHEDULED_AT,
                }),
            ],
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 500,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        await expect(
            useCase.execute({ transferId: 't1', vehicleId: 'van-1', driverId: 'driver-1' })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects unavailable vehicle', async () => {
        const { useCase } = await buildUseCase({
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 500,
                    available: false,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        await expect(
            useCase.execute({ transferId: 'transfer-1', vehicleId: 'van-1', driverId: 'driver-1' })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects when driver does not exist', async () => {
        const { useCase } = await buildUseCase({
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 500,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
            assignableDriverLookup: createTestAssignableDriverLookup(),
        });

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                vehicleId: 'van-1',
                driverId: 'missing-driver',
            })
        ).rejects.toBeInstanceOf(TransfersNotFoundError);
    });

    it('rejects driver without Driver role', async () => {
        const { useCase } = await buildUseCase({
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 500,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
            assignableDriverLookup: createTestAssignableDriverLookup([
                { id: 'operator-1', name: 'Op', role: Role.Operator, isActive: true },
            ]),
        });

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                vehicleId: 'van-1',
                driverId: 'operator-1',
            })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('rejects inactive driver', async () => {
        const { useCase } = await buildUseCase({
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 500,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
            assignableDriverLookup: createTestAssignableDriverLookup([
                {
                    id: 'inactive-driver',
                    name: 'Inactive',
                    role: Role.Driver,
                    isActive: false,
                },
            ]),
        });

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                vehicleId: 'van-1',
                driverId: 'inactive-driver',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects empty driverId', async () => {
        const { useCase } = await buildUseCase({
            vehicles: [
                {
                    id: 'van-1',
                    licensePlate: 'ABC1234',
                    type: 'van',
                    capacity: 500,
                    available: true,
                    gpsDeviceId: 'gps-1',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        await expect(
            useCase.execute({ transferId: 'transfer-1', vehicleId: 'van-1', driverId: '  ' })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('rejects when no transfer exists for the booking', async () => {
        const { useCase } = await buildUseCase({ transfers: [] });

        await expect(
            useCase.execute({ transferId: 'missing', vehicleId: 'van-1', driverId: 'driver-1' })
        ).rejects.toBeInstanceOf(TransfersNotFoundError);
    });

    it('rejects vehicle that does not meet category type hierarchy', async () => {
        const { useCase } = await buildUseCase({
            transfers: [
                sampleTransfer({
                    categories: [
                        {
                            categoryId: '56',
                            requiresRefrigeration: false,
                            allowedVehicleTypes: ['van'],
                            generatesAlerts: false,
                        },
                    ],
                }),
            ],
            vehicles: [
                {
                    id: 'auto-1',
                    licensePlate: 'AUTO001',
                    type: 'auto',
                    capacity: 500,
                    available: true,
                    gpsDeviceId: 'gps-auto',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                vehicleId: 'auto-1',
                driverId: 'driver-laura',
            })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('rejects auto when goods load requires van even with high capacity', async () => {
        const { useCase } = await buildUseCase({
            transfers: [
                sampleTransfer({
                    categories: [],
                    goods: [{ description: 'heavy', size: 25, categoryId: '56' }],
                }),
            ],
            vehicles: [
                {
                    id: 'auto-1',
                    licensePlate: 'AUTO002',
                    type: 'auto',
                    capacity: 10_000,
                    available: true,
                    gpsDeviceId: 'gps-auto-2',
                    customCharacteristics: {},
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            ],
        });

        await expect(
            useCase.execute({
                transferId: 'transfer-1',
                vehicleId: 'auto-1',
                driverId: 'driver-laura',
            })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });
});
