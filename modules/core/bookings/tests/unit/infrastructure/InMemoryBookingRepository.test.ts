import { beforeEach, describe, expect, it } from 'vitest';

import { BookingStatus, type Booking } from '../../../src/domain/Booking';
import { InMemoryBookingRepository } from '../../../src/infrastructure/InMemoryBookingRepository';

function booking(overrides: Partial<Booking> = {}): Booking {
    return {
        id: 'booking-1',
        customerId: 'cust-1',
        companyId: null,
        origin: 'Centro',
        destination: 'Pocitos',
        date: new Date('2026-06-01T12:00:00Z'),
        inferredCategoryId: '56',
        goods: [],
        status: BookingStatus.ReadyForPayment,
        createdAt: new Date('2026-01-01T12:00:00Z'),
        ...overrides,
    };
}

let repository: InMemoryBookingRepository;

beforeEach(() => {
    repository = new InMemoryBookingRepository();
});

describe('InMemoryBookingRepository', () => {
    it('saves a booking and retrieves it by id', async () => {
        const saved = booking();
        await repository.save(saved);

        await expect(repository.findById('booking-1')).resolves.toEqual(saved);
    });

    it('returns null when the booking does not exist', async () => {
        await expect(repository.findById('missing')).resolves.toBeNull();
    });

    it('overwrites a booking saved with the same id', async () => {
        await repository.save(booking({ status: BookingStatus.PendingClassification }));
        await repository.save(booking({ status: BookingStatus.ReadyForPayment }));

        await expect(repository.findById('booking-1')).resolves.toMatchObject({
            status: BookingStatus.ReadyForPayment,
        });
    });

    describe('query', () => {
        it('returns only the bookings of the given customer', async () => {
            await repository.save(booking({ id: 'a', customerId: 'cust-1' }));
            await repository.save(booking({ id: 'b', customerId: 'cust-2' }));

            const result = await repository.query({ customerId: 'cust-1' });

            expect(result.map((b) => b.id)).toEqual(['a']);
        });

        it('filters by status', async () => {
            await repository.save(booking({ id: 'ready', status: BookingStatus.ReadyForPayment }));
            await repository.save(
                booking({ id: 'pending', status: BookingStatus.PendingClassification })
            );

            const result = await repository.query({
                customerId: 'cust-1',
                status: BookingStatus.PendingClassification,
            });

            expect(result.map((b) => b.id)).toEqual(['pending']);
        });

        it('filters by the transport date range (dateFrom/dateTo, inclusive)', async () => {
            await repository.save(booking({ id: 'before', date: new Date('2026-05-31T12:00:00Z') }));
            await repository.save(booking({ id: 'inside', date: new Date('2026-06-15T12:00:00Z') }));
            await repository.save(booking({ id: 'after', date: new Date('2026-07-01T12:00:00Z') }));

            const result = await repository.query({
                customerId: 'cust-1',
                dateFrom: new Date('2026-06-01T00:00:00Z'),
                dateTo: new Date('2026-06-30T23:59:59Z'),
            });

            expect(result.map((b) => b.id)).toEqual(['inside']);
        });

        it('filters by the creation date range (createdFrom/createdTo, inclusive)', async () => {
            await repository.save(
                booking({ id: 'old', createdAt: new Date('2026-01-01T12:00:00Z') })
            );
            await repository.save(
                booking({ id: 'recent', createdAt: new Date('2026-03-01T12:00:00Z') })
            );

            const result = await repository.query({
                customerId: 'cust-1',
                createdFrom: new Date('2026-02-01T00:00:00Z'),
            });

            expect(result.map((b) => b.id)).toEqual(['recent']);
        });

        it('combines both date ranges', async () => {
            await repository.save(
                booking({
                    id: 'match',
                    date: new Date('2026-06-10T12:00:00Z'),
                    createdAt: new Date('2026-02-10T12:00:00Z'),
                })
            );
            await repository.save(
                booking({
                    id: 'wrong-created',
                    date: new Date('2026-06-10T12:00:00Z'),
                    createdAt: new Date('2026-01-01T12:00:00Z'),
                })
            );

            const result = await repository.query({
                customerId: 'cust-1',
                dateFrom: new Date('2026-06-01T00:00:00Z'),
                dateTo: new Date('2026-06-30T23:59:59Z'),
                createdFrom: new Date('2026-02-01T00:00:00Z'),
            });

            expect(result.map((b) => b.id)).toEqual(['match']);
        });

        it('orders results by createdAt descending', async () => {
            await repository.save(
                booking({ id: 'oldest', createdAt: new Date('2026-01-01T12:00:00Z') })
            );
            await repository.save(
                booking({ id: 'newest', createdAt: new Date('2026-03-01T12:00:00Z') })
            );
            await repository.save(
                booking({ id: 'middle', createdAt: new Date('2026-02-01T12:00:00Z') })
            );

            const result = await repository.query({ customerId: 'cust-1' });

            expect(result.map((b) => b.id)).toEqual(['newest', 'middle', 'oldest']);
        });
    });

    describe('hasBookingUsingCategory', () => {
        it('is true when some booking has a good assigned to the category', async () => {
            await repository.save(
                booking({ id: 'a', goods: [{ description: 'monitor', categoryId: '56' }] })
            );

            await expect(repository.hasBookingUsingCategory('56')).resolves.toBe(true);
        });

        it('is false when no booking uses the category', async () => {
            await repository.save(
                booking({ id: 'a', goods: [{ description: 'monitor', categoryId: '56' }] })
            );

            await expect(repository.hasBookingUsingCategory('166')).resolves.toBe(false);
        });

        it('ignores unclassified goods (categoryId null)', async () => {
            await repository.save(
                booking({ id: 'a', goods: [{ description: 'algo raro', categoryId: null }] })
            );

            await expect(repository.hasBookingUsingCategory('56')).resolves.toBe(false);
        });
    });
});
