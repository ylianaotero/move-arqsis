import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { TransferStatus } from '../../src/domain/Transfer';
import { PostgresTransferRepository } from '../../src/infrastructure/PostgresTransferRepository';
import { sampleTransfer } from '../shared/transferRepository.contract';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgresTransferRepository', () => {
    let pool: pg.Pool;
    let repository: PostgresTransferRepository;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'transfers');
        repository = new PostgresTransferRepository(pool);
    });

    afterAll(async () => {
        await pool.end();
    });

    it('persists and reads a transfer by bookingId', async () => {
        const suffix = Date.now();
        const transfer = sampleTransfer({
            id: `integration-transfer-${suffix}`,
            bookingId: `integration-booking-${suffix}`,
        });

        await repository.save(transfer);

        await expect(repository.findByBookingId(transfer.bookingId)).resolves.toEqual(transfer);
    });

    it('upserts a transfer on save', async () => {
        const suffix = Date.now();
        const transfer = sampleTransfer({
            id: `integration-transfer-upsert-${suffix}`,
            bookingId: `integration-booking-upsert-${suffix}`,
            status: TransferStatus.Requested,
        });

        await repository.save(transfer);
        await repository.save({ ...transfer, status: TransferStatus.Assigned });

        await expect(repository.findByBookingId(transfer.bookingId)).resolves.toMatchObject({
            status: TransferStatus.Assigned,
        });
    });

    it('lists transfers ordered by createdAt descending', async () => {
        const suffix = Date.now();

        await repository.save(
            sampleTransfer({
                id: `integration-transfer-old-${suffix}`,
                bookingId: `integration-booking-old-${suffix}`,
                createdAt: new Date('2026-01-01T12:00:00Z'),
            })
        );
        await repository.save(
            sampleTransfer({
                id: `integration-transfer-new-${suffix}`,
                bookingId: `integration-booking-new-${suffix}`,
                createdAt: new Date('2026-03-01T12:00:00Z'),
            })
        );

        const ids = (await repository.list())
            .filter((transfer) => transfer.id.endsWith(`-${suffix}`))
            .map((transfer) => transfer.id);

        expect(ids).toEqual([
            `integration-transfer-new-${suffix}`,
            `integration-transfer-old-${suffix}`,
        ]);
    });

    it('queries active transfers with category filter', async () => {
        const suffix = Date.now();

        await repository.save(
            sampleTransfer({
                id: `integration-query-match-${suffix}`,
                bookingId: `integration-booking-query-match-${suffix}`,
                status: TransferStatus.InProgress,
                vehicleId: 'van-query',
                driverId: 'driver-query',
                goods: [{ description: 'monitor', categoryId: '56' }],
            })
        );
        await repository.save(
            sampleTransfer({
                id: `integration-query-other-${suffix}`,
                bookingId: `integration-booking-query-other-${suffix}`,
                status: TransferStatus.Completed,
                goods: [{ description: 'monitor', categoryId: '56' }],
            })
        );

        const result = await repository.query({
            active: true,
            categoryId: '56',
            page: 1,
            pageSize: 50,
        });

        const ids = result.items
            .filter((transfer) => transfer.id.endsWith(`-${suffix}`))
            .map((transfer) => transfer.id);

        expect(ids).toEqual([`integration-query-match-${suffix}`]);
    });
});
