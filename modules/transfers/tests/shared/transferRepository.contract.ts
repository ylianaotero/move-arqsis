import { beforeEach, describe, expect, it } from 'vitest';

import type { TransferRepository } from '../../src/application/ports/TransferRepository';
import { TransferStatus, type Transfer } from '../../src/domain/Transfer';

export function sampleTransfer(overrides: Partial<Transfer> = {}): Transfer {
    return {
        id: 'transfer-1',
        bookingId: 'booking-1',
        customerId: 'customer-1',
        status: TransferStatus.Requested,
        createdAt: new Date('2026-01-01T12:00:00Z'),
        scheduledAt: new Date('2026-06-15T14:00:00.000Z'),
        origin: 'Centro',
        originLatitude: null,
        originLongitude: null,
        destination: 'Pocitos',
        destinationLatitude: null,
        destinationLongitude: null,
        goods: [{ description: 'monitor', size: 10, categoryId: '56' }],
        vehicleId: null,
        driverId: null,
        assignedAt: null,
        startedAt: null,
        completedAt: null,
        generatesAlerts: false,
        categories: [],
        ...overrides,
    };
}

/**
 * Shared behavior checklist for any {@link TransferRepository} adapter.
 */
export function describeTransferRepositoryContract(
    title: string,
    createRepository: () => TransferRepository | Promise<TransferRepository>
): void {
    describe(title, () => {
        let repository: TransferRepository;

        beforeEach(async () => {
            repository = await createRepository();
        });

        it('saves a transfer and finds it by bookingId', async () => {
            const saved = sampleTransfer();
            await repository.save(saved);

            await expect(repository.findByBookingId('booking-1')).resolves.toEqual(saved);
        });

        it('finds a transfer by id', async () => {
            const saved = sampleTransfer();
            await repository.save(saved);

            await expect(repository.findById('transfer-1')).resolves.toEqual(saved);
        });

        it('returns null when no transfer exists for the booking', async () => {
            await expect(repository.findByBookingId('missing')).resolves.toBeNull();
        });

        it('overwrites a transfer saved with the same id', async () => {
            await repository.save(sampleTransfer({ status: TransferStatus.Requested }));
            await repository.save(sampleTransfer({ status: TransferStatus.Assigned }));

            await expect(repository.findByBookingId('booking-1')).resolves.toMatchObject({
                status: TransferStatus.Assigned,
            });
        });

        it('lists transfers ordered by createdAt descending', async () => {
            await repository.save(
                sampleTransfer({
                    id: 'old',
                    bookingId: 'booking-old',
                    createdAt: new Date('2026-01-01T12:00:00Z'),
                })
            );
            await repository.save(
                sampleTransfer({
                    id: 'new',
                    bookingId: 'booking-new',
                    createdAt: new Date('2026-03-01T12:00:00Z'),
                })
            );

            const ids = (await repository.list()).map((transfer) => transfer.id);

            expect(ids).toEqual(['new', 'old']);
        });

        it('finds schedule conflicts for the same vehicle and time', async () => {
            const scheduledAt = new Date('2026-06-15T14:00:00.000Z');
            await repository.save(
                sampleTransfer({
                    id: 'pending',
                    bookingId: 'booking-pending',
                    scheduledAt,
                })
            );
            await repository.save(
                sampleTransfer({
                    id: 'busy',
                    bookingId: 'booking-busy',
                    status: TransferStatus.Assigned,
                    vehicleId: 'van-1',
                    driverId: 'driver-1',
                    assignedAt: new Date(),
                    scheduledAt,
                })
            );

            const conflicts = await repository.findScheduleConflicts(
                'vehicle',
                'van-1',
                scheduledAt,
                'pending'
            );

            expect(conflicts).toHaveLength(1);
            expect(conflicts[0]?.id).toBe('busy');
        });

        it('finds schedule conflicts for the same driver and time', async () => {
            const scheduledAt = new Date('2026-06-15T14:00:00.000Z');
            await repository.save(
                sampleTransfer({
                    id: 'pending',
                    bookingId: 'booking-pending',
                    scheduledAt,
                })
            );
            await repository.save(
                sampleTransfer({
                    id: 'busy',
                    bookingId: 'booking-busy',
                    status: TransferStatus.Assigned,
                    vehicleId: 'van-1',
                    driverId: 'driver-1',
                    assignedAt: new Date(),
                    scheduledAt,
                })
            );

            const conflicts = await repository.findScheduleConflicts(
                'driver',
                'driver-1',
                scheduledAt,
                'pending'
            );

            expect(conflicts).toHaveLength(1);
            expect(conflicts[0]?.id).toBe('busy');
        });

        it('query with active=true returns only assigned and in_progress transfers', async () => {
            await repository.save(sampleTransfer({ id: 'requested', bookingId: 'b-requested' }));
            await repository.save(
                sampleTransfer({
                    id: 'assigned',
                    bookingId: 'b-assigned',
                    status: TransferStatus.Assigned,
                    vehicleId: 'van-1',
                    driverId: 'driver-1',
                    assignedAt: new Date('2026-06-01T10:00:00Z'),
                })
            );
            await repository.save(
                sampleTransfer({
                    id: 'in-progress',
                    bookingId: 'b-in-progress',
                    status: TransferStatus.InProgress,
                    vehicleId: 'van-2',
                    driverId: 'driver-2',
                    assignedAt: new Date('2026-06-01T11:00:00Z'),
                    startedAt: new Date('2026-06-01T12:00:00Z'),
                })
            );
            await repository.save(
                sampleTransfer({
                    id: 'completed',
                    bookingId: 'b-completed',
                    status: TransferStatus.Completed,
                    completedAt: new Date('2026-06-01T13:00:00Z'),
                })
            );

            const result = await repository.query({ active: true, page: 1, pageSize: 50 });

            expect(result.totalItems).toBe(2);
            expect(result.items.map((transfer) => transfer.id).sort()).toEqual([
                'assigned',
                'in-progress',
            ]);
        });

        it('query filters by vehicleId, driverId and categoryId', async () => {
            await repository.save(
                sampleTransfer({
                    id: 'match',
                    bookingId: 'b-match',
                    status: TransferStatus.InProgress,
                    vehicleId: 'van-1',
                    driverId: 'driver-1',
                    startedAt: new Date('2026-06-01T12:00:00Z'),
                    goods: [{ description: 'monitor', categoryId: '56' }],
                })
            );
            await repository.save(
                sampleTransfer({
                    id: 'other',
                    bookingId: 'b-other',
                    status: TransferStatus.Assigned,
                    vehicleId: 'van-2',
                    driverId: 'driver-2',
                    goods: [{ description: 'sofa', categoryId: '12' }],
                })
            );

            const byVehicle = await repository.query({
                active: true,
                vehicleId: 'van-1',
                page: 1,
                pageSize: 50,
            });
            expect(byVehicle.items.map((transfer) => transfer.id)).toEqual(['match']);

            const byDriver = await repository.query({
                active: true,
                driverId: 'driver-2',
                page: 1,
                pageSize: 50,
            });
            expect(byDriver.items.map((transfer) => transfer.id)).toEqual(['other']);

            const byCategory = await repository.query({
                active: true,
                categoryId: '56',
                page: 1,
                pageSize: 50,
            });
            expect(byCategory.items.map((transfer) => transfer.id)).toEqual(['match']);
        });

        it('query paginates results', async () => {
            for (let index = 0; index < 3; index++) {
                await repository.save(
                    sampleTransfer({
                        id: `active-${index}`,
                        bookingId: `b-active-${index}`,
                        status: TransferStatus.Assigned,
                        vehicleId: `van-${index}`,
                        driverId: `driver-${index}`,
                        assignedAt: new Date(`2026-06-0${index + 1}T10:00:00Z`),
                    })
                );
            }

            const page1 = await repository.query({ active: true, page: 1, pageSize: 2 });
            const page2 = await repository.query({ active: true, page: 2, pageSize: 2 });

            expect(page1.totalItems).toBe(3);
            expect(page1.items).toHaveLength(2);
            expect(page2.items).toHaveLength(1);
        });
    });
}
