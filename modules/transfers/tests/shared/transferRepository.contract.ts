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
        destination: 'Pocitos',
        goods: [{ description: 'monitor', size: 10, categoryId: '56' }],
        vehicleId: null,
        driverId: null,
        assignedAt: null,
        startedAt: null,
        completedAt: null,
        generatesAlerts: false,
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
    });
}
