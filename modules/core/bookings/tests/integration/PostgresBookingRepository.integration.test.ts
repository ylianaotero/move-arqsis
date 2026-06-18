import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { PostgresBookingRepository } from '../../src/infrastructure/PostgresBookingRepository';
import { describeBookingRepositoryContract } from '../shared/bookingRepository.contract';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgresBookingRepository', () => {
    let pool: pg.Pool;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'core');
    });

    afterAll(async () => {
        await pool.end();
    });

    beforeEach(async () => {
        await pool.query('TRUNCATE bookings CASCADE'); // Truncate the bookings table to ensure a clean state for each test
    });

    describeBookingRepositoryContract(
        'PostgresBookingRepository',
        () => new PostgresBookingRepository(pool)
    );
});
