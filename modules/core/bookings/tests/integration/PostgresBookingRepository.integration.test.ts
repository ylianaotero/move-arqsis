import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { BookingStatus } from '../../src/domain/Booking';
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

    it('persists goods in booking_goods', async () => {
        const booking = sampleBooking({
            id: `integration-booking-goods-${Date.now()}`,
            goods: [{ description: 'Monitor HP', value: 500, size: 2, categoryId: '56' }],
        });

        await repository.save(booking);

        await expect(repository.findById(booking.id)).resolves.toMatchObject({
            goods: [{ description: 'Monitor HP', value: 500, size: 2, categoryId: '56' }],
        });
    });

    it('queries bookings by customer and status', async () => {
        const suffix = Date.now();
        const customerId = `integration-customer-${suffix}`;

        await repository.save(
            sampleBooking({
                id: `integration-ready-${suffix}`,
                customerId,
                status: BookingStatus.ReadyForPayment,
            })
        );
        await repository.save(
            sampleBooking({
                id: `integration-pending-${suffix}`,
                customerId,
                status: BookingStatus.PendingClassification,
            })
        );

        const result = await repository.query({
            customerId,
            status: BookingStatus.PendingClassification,
            page: 1,
            pageSize: 50,
            sortDirection: 'desc',
        });

        expect(result.items.map((booking) => booking.id)).toEqual([`integration-pending-${suffix}`]);
        expect(result.items[0]?.goodsCount).toBe(0);
    });

    it('reports whether a category is used by a booking good', async () => {
        const booking = sampleBooking({
            id: `integration-booking-category-${Date.now()}`,
            goods: [{ description: 'Monitor', categoryId: '56' }],
        });

        await repository.save(booking);

        await expect(repository.hasBookingUsingCategory('56')).resolves.toBe(true);
        await expect(repository.hasBookingUsingCategory('166')).resolves.toBe(false);
    });
});
