import { beforeEach, describe, expect, it } from 'vitest';

import { InMemoryVehicleRepository, ManageVehicles } from '../../../src';
import {
    TransfersConflictError,
    TransfersNotFoundError,
    TransfersValidationError,
} from '../../../src/domain/errors';
import { createFakeClock } from '../../doubles/fakeClock';
import { noopEventPublisher } from '../../doubles/noopEventPublisher';

const NOW = new Date('2026-01-01T12:00:00Z');

const validInput = {
    licensePlate: 'abc1234',
    type: 'van',
    capacity: 1500,
    available: true,
    gpsDeviceId: 'gps-001',
    customCharacteristics: { refrigerated: 'true' },
};

let repository: InMemoryVehicleRepository;
let sequence: number;
let useCase: ManageVehicles;

beforeEach(() => {
    repository = new InMemoryVehicleRepository();
    sequence = 0;
    useCase = new ManageVehicles({
        clock: createFakeClock(NOW),
        idGenerator: { next: () => `veh-${++sequence}` },
        vehicleRepository: repository,
        eventPublisher: noopEventPublisher,
    });
});

describe('ManageVehicles', () => {
    it('creates a vehicle with generated id, normalized plate and timestamps', async () => {
        const vehicle = await useCase.create(validInput);

        expect(vehicle).toEqual({
            id: 'veh-1',
            licensePlate: 'ABC1234',
            type: 'van',
            capacity: 1500,
            available: true,
            gpsDeviceId: 'gps-001',
            customCharacteristics: { refrigerated: 'true' },
            createdAt: NOW,
            updatedAt: NOW,
        });
        await expect(repository.findById('veh-1')).resolves.toEqual(vehicle);
    });

    it('defaults customCharacteristics to an empty object when omitted', async () => {
        const { customCharacteristics: _, ...inputWithoutCustom } = validInput;
        const vehicle = await useCase.create(inputWithoutCustom);

        expect(vehicle.customCharacteristics).toEqual({});
    });

    it('lists every persisted vehicle', async () => {
        await useCase.create(validInput);
        await useCase.create({ ...validInput, licensePlate: 'XYZ9999', gpsDeviceId: 'gps-002' });

        const vehicles = await useCase.list();

        expect(vehicles).toHaveLength(2);
        expect(vehicles.map((vehicle) => vehicle.licensePlate)).toEqual(['ABC1234', 'XYZ9999']);
    });

    it('returns a vehicle by id', async () => {
        const created = await useCase.create(validInput);

        await expect(useCase.get(created.id)).resolves.toMatchObject({
            id: created.id,
            licensePlate: 'ABC1234',
        });
    });

    it('rejects create when required fields are missing or invalid', async () => {
        await expect(
            useCase.create({ ...validInput, licensePlate: '  ' })
        ).rejects.toBeInstanceOf(TransfersValidationError);
        await expect(
            useCase.create({ ...validInput, type: '' })
        ).rejects.toBeInstanceOf(TransfersValidationError);
        await expect(
            useCase.create({ ...validInput, gpsDeviceId: '  ' })
        ).rejects.toBeInstanceOf(TransfersValidationError);
        await expect(
            useCase.create({ ...validInput, capacity: 0 })
        ).rejects.toBeInstanceOf(TransfersValidationError);
        await expect(
            useCase.create({ ...validInput, capacity: -10 })
        ).rejects.toBeInstanceOf(TransfersValidationError);
        await expect(
            useCase.create({ ...validInput, available: 'yes' as unknown as boolean })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('rejects invalid customCharacteristics', async () => {
        await expect(
            useCase.create({
                ...validInput,
                customCharacteristics: ['not', 'an', 'object'] as unknown as Record<string, string>,
            })
        ).rejects.toBeInstanceOf(TransfersValidationError);

        await expect(
            useCase.create({
                ...validInput,
                customCharacteristics: { refrigerated: true as unknown as string },
            })
        ).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('rejects duplicate license plates on create', async () => {
        await useCase.create(validInput);

        await expect(
            useCase.create({ ...validInput, gpsDeviceId: 'gps-002' })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects duplicate GPS devices on create', async () => {
        await useCase.create(validInput);

        await expect(
            useCase.create({ ...validInput, licensePlate: 'OTHER123' })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('updates an existing vehicle and refreshes updatedAt', async () => {
        const created = await useCase.create(validInput);
        const later = new Date('2026-01-02T12:00:00Z');
        useCase = new ManageVehicles({
            clock: createFakeClock(later),
            idGenerator: { next: () => `veh-${++sequence}` },
            vehicleRepository: repository,
            eventPublisher: noopEventPublisher,
        });

        const updated = await useCase.update({
            vehicleId: created.id,
            licensePlate: 'new1234',
            type: 'truck',
            capacity: 3000,
            available: false,
            gpsDeviceId: 'gps-010',
            customCharacteristics: { liftGate: 'true' },
        });

        expect(updated).toMatchObject({
            id: created.id,
            licensePlate: 'NEW1234',
            type: 'truck',
            capacity: 3000,
            available: false,
            gpsDeviceId: 'gps-010',
            customCharacteristics: { liftGate: 'true' },
            createdAt: NOW,
            updatedAt: later,
        });
    });

    it('allows update to keep the same license plate and GPS for the same vehicle', async () => {
        const created = await useCase.create(validInput);

        await expect(
            useCase.update({
                vehicleId: created.id,
                ...validInput,
                type: 'pickup',
            })
        ).resolves.toMatchObject({
            id: created.id,
            licensePlate: 'ABC1234',
            gpsDeviceId: 'gps-001',
            type: 'pickup',
        });
    });

    it('rejects update when license plate or GPS belong to another vehicle', async () => {
        const first = await useCase.create(validInput);
        await useCase.create({
            ...validInput,
            licensePlate: 'OTHER999',
            gpsDeviceId: 'gps-002',
        });

        await expect(
            useCase.update({
                vehicleId: first.id,
                ...validInput,
                licensePlate: 'OTHER999',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);

        await expect(
            useCase.update({
                vehicleId: first.id,
                ...validInput,
                gpsDeviceId: 'gps-002',
            })
        ).rejects.toBeInstanceOf(TransfersConflictError);
    });

    it('rejects get/update/delete when the vehicle does not exist', async () => {
        await expect(useCase.get('missing')).rejects.toBeInstanceOf(TransfersNotFoundError);
        await expect(
            useCase.update({ vehicleId: 'missing', ...validInput })
        ).rejects.toBeInstanceOf(TransfersNotFoundError);
        await expect(useCase.delete('missing')).rejects.toBeInstanceOf(TransfersNotFoundError);
    });

    it('rejects get/update/delete when vehicleId is blank', async () => {
        await expect(useCase.get('  ')).rejects.toBeInstanceOf(TransfersValidationError);
        await expect(useCase.delete('  ')).rejects.toBeInstanceOf(TransfersValidationError);
    });

    it('deletes an existing vehicle', async () => {
        const created = await useCase.create(validInput);

        await useCase.delete(created.id);

        await expect(useCase.list()).resolves.toEqual([]);
        await expect(repository.findByLicensePlate('ABC1234')).resolves.toBeNull();
        await expect(repository.findByGpsDeviceId('gps-001')).resolves.toBeNull();
    });
});
