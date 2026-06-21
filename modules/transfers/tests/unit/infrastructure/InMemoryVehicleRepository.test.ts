import type { Vehicle } from '../../../src/domain/Vehicle';
import { beforeEach, describe, expect, it } from 'vitest';

import { InMemoryVehicleRepository } from '../../../src';

const NOW = new Date('2026-01-01T12:00:00Z');

function vehicle(overrides: Partial<Vehicle> = {}): Vehicle {
    return {
        id: 'veh-1',
        licensePlate: 'ABC1234',
        type: 'van',
        capacity: 1500,
        available: true,
        gpsDeviceId: 'gps-001',
        customCharacteristics: {},
        createdAt: NOW,
        updatedAt: NOW,
        ...overrides,
    };
}

let repository: InMemoryVehicleRepository;

beforeEach(() => {
    repository = new InMemoryVehicleRepository();
});

describe('InMemoryVehicleRepository', () => {
    it('lists an empty collection initially', async () => {
        await expect(repository.list()).resolves.toEqual([]);
    });

    it('seeds vehicles from the constructor', async () => {
        repository = new InMemoryVehicleRepository([
            vehicle({ id: 'veh-1', licensePlate: 'AAA1111', gpsDeviceId: 'gps-1' }),
            vehicle({ id: 'veh-2', licensePlate: 'BBB2222', gpsDeviceId: 'gps-2' }),
        ]);

        await expect(repository.list()).resolves.toHaveLength(2);
        await expect(repository.findById('veh-2')).resolves.toMatchObject({ licensePlate: 'BBB2222' });
    });

    it('finds a vehicle by id, license plate and GPS device id', async () => {
        const saved = vehicle();
        await repository.save(saved);

        await expect(repository.findById('veh-1')).resolves.toEqual(saved);
        await expect(repository.findByLicensePlate('ABC1234')).resolves.toEqual(saved);
        await expect(repository.findByGpsDeviceId('gps-001')).resolves.toEqual(saved);
    });

    it('returns null when lookups miss', async () => {
        await expect(repository.findById('missing')).resolves.toBeNull();
        await expect(repository.findByLicensePlate('MISSING')).resolves.toBeNull();
        await expect(repository.findByGpsDeviceId('missing-gps')).resolves.toBeNull();
    });

    it('overwrites a vehicle saved with the same id', async () => {
        await repository.save(vehicle({ type: 'van' }));
        await repository.save(vehicle({ type: 'truck' }));

        await expect(repository.findById('veh-1')).resolves.toMatchObject({ type: 'truck' });
    });

    it('updates secondary indexes when license plate or GPS change', async () => {
        await repository.save(vehicle());

        await repository.save(
            vehicle({
                licensePlate: 'NEW9999',
                gpsDeviceId: 'gps-999',
            })
        );

        await expect(repository.findByLicensePlate('ABC1234')).resolves.toBeNull();
        await expect(repository.findByLicensePlate('NEW9999')).resolves.toMatchObject({ id: 'veh-1' });
        await expect(repository.findByGpsDeviceId('gps-001')).resolves.toBeNull();
        await expect(repository.findByGpsDeviceId('gps-999')).resolves.toMatchObject({ id: 'veh-1' });
    });

    it('deletes an existing vehicle and clears its indexes', async () => {
        await repository.save(vehicle());

        await expect(repository.delete('veh-1')).resolves.toBe(true);
        await expect(repository.findById('veh-1')).resolves.toBeNull();
        await expect(repository.findByLicensePlate('ABC1234')).resolves.toBeNull();
        await expect(repository.findByGpsDeviceId('gps-001')).resolves.toBeNull();
    });

    it('reports false when deleting a vehicle that does not exist', async () => {
        await expect(repository.delete('missing')).resolves.toBe(false);
    });
});
