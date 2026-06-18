import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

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
});
