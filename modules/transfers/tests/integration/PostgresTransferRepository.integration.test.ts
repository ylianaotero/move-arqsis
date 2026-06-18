import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { PostgresTransferRepository } from '../../src/infrastructure/PostgresTransferRepository';
import { describeTransferRepositoryContract } from '../shared/transferRepository.contract';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgresTransferRepository', () => {
    let pool: pg.Pool;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'transfers');
    });

    afterAll(async () => {
        await pool.end();
    });

    beforeEach(async () => {
        await pool.query('TRUNCATE transfers');
    });

    describeTransferRepositoryContract(
        'PostgresTransferRepository',
        () => new PostgresTransferRepository(pool)
    );
});
