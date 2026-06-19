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
    });
}
