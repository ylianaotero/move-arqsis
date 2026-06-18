import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { PostgresBookingRepository } from '../../src/infrastructure/PostgresBookingRepository';
import { sampleBooking } from '../shared/bookingRepository.contract';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgresBookingRepository', () => {
    let pool: pg.Pool;
    let repository: PostgresBookingRepository;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'core');
        repository = new PostgresBookingRepository(pool);
    });

    afterAll(async () => {
        await pool.end();
    });

    it('persists and reads a booking', async () => {
        const booking = sampleBooking({ id: `integration-booking-${Date.now()}` });

        await repository.save(booking);

        await expect(repository.findById(booking.id)).resolves.toEqual(booking);
    });
});
