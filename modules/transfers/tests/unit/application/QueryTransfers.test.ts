import { beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_PAGE_SIZE } from '@move/shared/application';

import { QueryTransfers } from '../../../src/application/QueryTransfers';
import { TransfersValidationError } from '../../../src/domain/errors';
import { TransferStatus } from '../../../src/domain/Transfer';
import type { Vehicle } from '../../../src/domain/Vehicle';
import { InMemoryTransferRepository } from '../../../src/infrastructure/InMemoryTransferRepository';
import { InMemoryVehicleRepository } from '../../../src/infrastructure/InMemoryVehicleRepository';
import { StubActiveAlertsLookup } from '../../doubles/stubActiveAlertsLookup';
import { sampleTransfer } from '../../shared/transferRepository.contract';

function vehicle(overrides: Partial<Vehicle> = {}): Vehicle {
    return {
        id: 'van-1',
        licensePlate: 'VAN-12',
        type: 'van',
        capacity: 1000,
        available: false,
        gpsDeviceId: 'gps-1',
        customCharacteristics: {},
        createdAt: new Date('2026-01-01T12:00:00Z'),
        updatedAt: new Date('2026-01-01T12:00:00Z'),
        ...overrides,
    };
}

let transferRepository: InMemoryTransferRepository;
let vehicleRepository: InMemoryVehicleRepository;
let useCase: QueryTransfers;

beforeEach(() => {
    transferRepository = new InMemoryTransferRepository();
    vehicleRepository = new InMemoryVehicleRepository();
    useCase = new QueryTransfers({ repository: transferRepository, vehicleRepository });
});

describe('QueryTransfers.listActive', () => {
    it('returns only active transfers enriched with vehicle data', async () => {
        await vehicleRepository.save(vehicle());
        await transferRepository.save(
            sampleTransfer({
                id: 'active',
                bookingId: 'b-active',
                status: TransferStatus.InProgress,
                vehicleId: 'van-1',
                driverId: 'driver-laura',
                startedAt: new Date('2026-06-01T12:00:00Z'),
            })
        );
        await transferRepository.save(
            sampleTransfer({
                id: 'completed',
                bookingId: 'b-completed',
                status: TransferStatus.Completed,
            })
        );

        const result = await useCase.listActive({});

        expect(result.totalItems).toBe(1);
        expect(result.items[0]).toEqual({
            id: 'active',
            origin: 'Centro',
            destination: 'Pocitos',
            status: TransferStatus.InProgress,
            vehicle: { id: 'van-1', licensePlate: 'VAN-12', type: 'van' },
            driver: { id: 'driver-laura' },
            hasActiveAlerts: false,
            activeAlerts: [],
        });
    });

    it('filters by vehicleId, driverId and categoryId', async () => {
        await transferRepository.save(
            sampleTransfer({
                id: 'match',
                bookingId: 'b-match',
                status: TransferStatus.Assigned,
                vehicleId: 'van-1',
                driverId: 'driver-1',
                goods: [{ description: 'monitor', categoryId: '56' }],
            })
        );
        await transferRepository.save(
            sampleTransfer({
                id: 'other',
                bookingId: 'b-other',
                status: TransferStatus.Assigned,
                vehicleId: 'van-2',
                driverId: 'driver-2',
                goods: [{ description: 'sofa', categoryId: '12' }],
            })
        );

        const byVehicle = await useCase.listActive({ vehicleId: 'van-1' });
        expect(byVehicle.items.map((item) => item.id)).toEqual(['match']);

        const byDriver = await useCase.listActive({ driverId: 'driver-2' });
        expect(byDriver.items.map((item) => item.id)).toEqual(['other']);

        const byCategory = await useCase.listActive({ categoryId: '56' });
        expect(byCategory.items.map((item) => item.id)).toEqual(['match']);
    });

    it('defaults pagination', async () => {
        const result = await useCase.listActive({});

        expect(result.page).toBe(1);
        expect(result.pageSize).toBe(DEFAULT_PAGE_SIZE);
    });

    it('rejects invalid pagination', async () => {
        await expect(useCase.listActive({ page: 0 })).rejects.toBeInstanceOf(
            TransfersValidationError
        );
    });

    it('enriches active transfers with telemetry alerts', async () => {
        await transferRepository.save(
            sampleTransfer({
                id: 'with-alert',
                bookingId: 'b-alert',
                status: TransferStatus.InProgress,
                driverId: 'driver-1',
            })
        );
        await transferRepository.save(
            sampleTransfer({
                id: 'clean',
                bookingId: 'b-clean',
                status: TransferStatus.Assigned,
                driverId: 'driver-2',
            })
        );

        useCase = new QueryTransfers({
            repository: transferRepository,
            vehicleRepository,
            activeAlertsLookup: new StubActiveAlertsLookup([
                {
                    id: 'alert-1',
                    transferId: 'with-alert',
                    type: 'red_zone_entry',
                    description: 'Entered red zone',
                    triggeredAt: new Date('2026-06-01T12:10:00Z'),
                },
            ]),
        });

        const result = await useCase.listActive({});

        expect(result.items.find((item) => item.id === 'with-alert')).toMatchObject({
            hasActiveAlerts: true,
            activeAlerts: [
                {
                    id: 'alert-1',
                    type: 'red_zone_entry',
                    description: 'Entered red zone',
                    triggeredAt: '2026-06-01T12:10:00.000Z',
                },
            ],
        });
        expect(result.items.find((item) => item.id === 'clean')).toMatchObject({
            hasActiveAlerts: false,
            activeAlerts: [],
        });
    });

    it('filters by hasActiveAlerts', async () => {
        await transferRepository.save(
            sampleTransfer({
                id: 'with-alert',
                bookingId: 'b-alert',
                status: TransferStatus.InProgress,
            })
        );
        await transferRepository.save(
            sampleTransfer({
                id: 'clean',
                bookingId: 'b-clean',
                status: TransferStatus.Assigned,
            })
        );

        useCase = new QueryTransfers({
            repository: transferRepository,
            vehicleRepository,
            activeAlertsLookup: new StubActiveAlertsLookup([
                {
                    id: 'alert-1',
                    transferId: 'with-alert',
                    type: 'prolonged_stop',
                    description: 'Stopped too long',
                    triggeredAt: new Date('2026-06-01T12:10:00Z'),
                },
            ]),
        });

        const withAlerts = await useCase.listActive({ hasActiveAlerts: true });
        expect(withAlerts.totalItems).toBe(1);
        expect(withAlerts.items.map((item) => item.id)).toEqual(['with-alert']);

        const withoutAlerts = await useCase.listActive({ hasActiveAlerts: false });
        expect(withoutAlerts.totalItems).toBe(1);
        expect(withoutAlerts.items.map((item) => item.id)).toEqual(['clean']);
    });
});

describe('QueryTransfers.list', () => {
    it('returns all transfers without active filter', async () => {
        await transferRepository.save(sampleTransfer({ id: 'requested', bookingId: 'b-1' }));
        await transferRepository.save(
            sampleTransfer({
                id: 'completed',
                bookingId: 'b-2',
                status: TransferStatus.Completed,
            })
        );

        const transfers = await useCase.list();

        expect(transfers.map((transfer) => transfer.id).sort()).toEqual(['completed', 'requested']);
    });
});
