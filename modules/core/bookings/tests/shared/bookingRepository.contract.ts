import { beforeEach, describe, expect, it } from 'vitest';

import type { BookingRepository } from '../../src/application/ports/BookingRepository';
import { DEFAULT_PAGE_SIZE } from '@move/shared/application';
import { BookingStatus, type Booking } from '../../src/domain/Booking';
import { CENTRO, POCITOS } from '../fixtures/geoLocations';

export function sampleBooking(overrides: Partial<Booking> = {}): Booking {
    return {
        id: 'booking-1',
        customerId: 'cust-1',
        origin: CENTRO,
        destination: POCITOS,
        date: new Date('2026-06-01T12:00:00Z'),
        inferredCategoryId: '56',
        goods: [],
        status: BookingStatus.ReadyForPayment,
        cost: null,
        createdAt: new Date('2026-01-01T12:00:00Z'),
        updatedAt: new Date('2026-01-01T12:00:00Z'),
        ...overrides,
    };
}

/**
 * Shared behavior checklist for any {@link BookingRepository} adapter.
 * Reused by InMemory and Postgres tests so both implementations stay aligned.
 */
export function describeBookingRepositoryContract(
    title: string,
    createRepository: () => BookingRepository | Promise<BookingRepository>
): void {
    describe(title, () => {
        let repository: BookingRepository;

        beforeEach(async () => {
            repository = await createRepository();
        });

        it('saves a booking and retrieves it by id', async () => {
            const saved = sampleBooking();
            await repository.save(saved);

            await expect(repository.findById('booking-1')).resolves.toEqual(saved);
        });

        it('returns null when the booking does not exist', async () => {
            await expect(repository.findById('missing')).resolves.toBeNull();
        });

        it('overwrites a booking saved with the same id', async () => {
            await repository.save(
                sampleBooking({ status: BookingStatus.PendingClassification })
            );
            await repository.save(sampleBooking({ status: BookingStatus.ReadyForPayment }));

            await expect(repository.findById('booking-1')).resolves.toMatchObject({
                status: BookingStatus.ReadyForPayment,
            });
        });

        describe('query', () => {
            const baseFilter = {
                customerId: 'cust-1',
                page: 1,
                pageSize: DEFAULT_PAGE_SIZE,
                sortDirection: 'desc' as const,
            };

            it('returns only the bookings of the given customer', async () => {
                await repository.save(sampleBooking({ id: 'a', customerId: 'cust-1' }));
                await repository.save(sampleBooking({ id: 'b', customerId: 'cust-2' }));

                const result = await repository.query(baseFilter);

                expect(result.items.map((b) => b.id)).toEqual(['a']);
            });

            it('filters by status', async () => {
                await repository.save(
                    sampleBooking({ id: 'ready', status: BookingStatus.ReadyForPayment })
                );
                await repository.save(
                    sampleBooking({ id: 'pending', status: BookingStatus.PendingClassification })
                );

                const result = await repository.query({
                    ...baseFilter,
                    status: BookingStatus.PendingClassification,
                });

                expect(result.items.map((b) => b.id)).toEqual(['pending']);
            });

            it('filters by the transport date range (dateFrom/dateTo, inclusive)', async () => {
                await repository.save(
                    sampleBooking({ id: 'before', date: new Date('2026-05-31T12:00:00Z') })
                );
                await repository.save(
                    sampleBooking({ id: 'inside', date: new Date('2026-06-15T12:00:00Z') })
                );
                await repository.save(
                    sampleBooking({ id: 'after', date: new Date('2026-07-01T12:00:00Z') })
                );

                const result = await repository.query({
                    ...baseFilter,
                    dateFrom: new Date('2026-06-01T00:00:00Z'),
                    dateTo: new Date('2026-06-30T23:59:59Z'),
                });

                expect(result.items.map((b) => b.id)).toEqual(['inside']);
            });

            it('filters by the creation date range (createdFrom/createdTo, inclusive)', async () => {
                await repository.save(
                    sampleBooking({ id: 'old', createdAt: new Date('2026-01-01T12:00:00Z') })
                );
                await repository.save(
                    sampleBooking({ id: 'recent', createdAt: new Date('2026-03-01T12:00:00Z') })
                );

                const result = await repository.query({
                    ...baseFilter,
                    createdFrom: new Date('2026-02-01T00:00:00Z'),
                });

                expect(result.items.map((b) => b.id)).toEqual(['recent']);
            });

            it('combines both date ranges', async () => {
                await repository.save(
                    sampleBooking({
                        id: 'match',
                        date: new Date('2026-06-10T12:00:00Z'),
                        createdAt: new Date('2026-02-10T12:00:00Z'),
                    })
                );
                await repository.save(
                    sampleBooking({
                        id: 'wrong-created',
                        date: new Date('2026-06-10T12:00:00Z'),
                        createdAt: new Date('2026-01-01T12:00:00Z'),
                    })
                );

                const result = await repository.query({
                    ...baseFilter,
                    dateFrom: new Date('2026-06-01T00:00:00Z'),
                    dateTo: new Date('2026-06-30T23:59:59Z'),
                    createdFrom: new Date('2026-02-01T00:00:00Z'),
                });

                expect(result.items.map((b) => b.id)).toEqual(['match']);
            });

            it('orders results by createdAt descending, then id descending', async () => {
                await repository.save(
                    sampleBooking({ id: 'oldest', createdAt: new Date('2026-01-01T12:00:00Z') })
                );
                await repository.save(
                    sampleBooking({ id: 'newest', createdAt: new Date('2026-03-01T12:00:00Z') })
                );
                await repository.save(
                    sampleBooking({ id: 'middle', createdAt: new Date('2026-02-01T12:00:00Z') })
                );

                const result = await repository.query(baseFilter);

                expect(result.items.map((b) => b.id)).toEqual(['newest', 'middle', 'oldest']);
            });

            it('paginates with page and pageSize', async () => {
                await repository.save(
                    sampleBooking({ id: 'b-3', createdAt: new Date('2026-01-01T12:00:00Z') })
                );
                await repository.save(
                    sampleBooking({ id: 'b-2', createdAt: new Date('2026-02-01T12:00:00Z') })
                );
                await repository.save(
                    sampleBooking({ id: 'b-1', createdAt: new Date('2026-03-01T12:00:00Z') })
                );

                const firstPage = await repository.query({ ...baseFilter, page: 1, pageSize: 2 });

                expect(firstPage.items.map((booking) => booking.id)).toEqual(['b-1', 'b-2']);
                expect(firstPage.page).toBe(1);
                expect(firstPage.pageSize).toBe(2);
                expect(firstPage.totalItems).toBe(3);
                expect(firstPage.totalPages).toBe(2);

                const secondPage = await repository.query({ ...baseFilter, page: 2, pageSize: 2 });

                expect(secondPage.items.map((booking) => booking.id)).toEqual(['b-3']);
                expect(secondPage.page).toBe(2);
                expect(secondPage.totalItems).toBe(3);
            });

            it('uses id as a tiebreaker when createdAt matches', async () => {
                const createdAt = new Date('2026-02-01T12:00:00Z');
                await repository.save(sampleBooking({ id: 'b-a', createdAt }));
                await repository.save(sampleBooking({ id: 'b-z', createdAt }));

                const result = await repository.query({ ...baseFilter, page: 1, pageSize: 1 });

                expect(result.items.map((booking) => booking.id)).toEqual(['b-z']);
                expect(result.totalItems).toBe(2);
            });
            it('returns goodsCount without loading full goods', async () => {
                await repository.save(
                    sampleBooking({
                        id: 'with-goods',
                        goods: [
                            { description: 'monitor', categoryId: '56' },
                            { description: 'perfume', categoryId: '46' },
                        ],
                    })
                );

                const result = await repository.query(baseFilter);

                expect(result.items).toHaveLength(1);
                expect(result.items[0]).toMatchObject({ id: 'with-goods', goodsCount: 2 });
                expect(result.items[0]).not.toHaveProperty('goods');
            });

            it('returns all bookings when customerId is omitted', async () => {
                await repository.save(
                    sampleBooking({ id: 'oldest', createdAt: new Date('2026-01-01T12:00:00Z') })
                );
                await repository.save(
                    sampleBooking({ id: 'newest', createdAt: new Date('2026-03-01T12:00:00Z') })
                );

                const result = await repository.query({
                    page: 1,
                    pageSize: DEFAULT_PAGE_SIZE,
                    sortDirection: 'desc',
                });

                expect(result.items.map((b) => b.id)).toEqual(['newest', 'oldest']);
            });

            it('filters by status ordered by createdAt ascending (F19 FIFO)', async () => {
                await repository.save(
                    sampleBooking({
                        id: 'older',
                        status: BookingStatus.RequiresManualClassification,
                        createdAt: new Date('2026-01-01T12:00:00Z'),
                    })
                );
                await repository.save(
                    sampleBooking({
                        id: 'newer',
                        status: BookingStatus.RequiresManualClassification,
                        createdAt: new Date('2026-03-01T12:00:00Z'),
                    })
                );
                await repository.save(
                    sampleBooking({ id: 'ready', status: BookingStatus.ReadyForPayment })
                );

                const result = await repository.query({
                    status: BookingStatus.RequiresManualClassification,
                    page: 1,
                    pageSize: DEFAULT_PAGE_SIZE,
                    sortDirection: 'asc',
                });

                expect(result.items.map((b) => b.id)).toEqual(['older', 'newer']);
            });
        });

        describe('hasBookingUsingCategory', () => {
            it('is true when some booking has a good assigned to the category', async () => {
                await repository.save(
                    sampleBooking({ id: 'a', goods: [{ description: 'monitor', categoryId: '56' }] })
                );

                await expect(repository.hasBookingUsingCategory('56')).resolves.toBe(true);
            });

            it('is false when no booking uses the category', async () => {
                await repository.save(
                    sampleBooking({ id: 'a', goods: [{ description: 'monitor', categoryId: '56' }] })
                );

                await expect(repository.hasBookingUsingCategory('166')).resolves.toBe(false);
            });

            it('ignores unclassified goods (categoryId null)', async () => {
                await repository.save(
                    sampleBooking({
                        id: 'a',
                        goods: [{ description: 'algo raro', categoryId: null }],
                    })
                );

                await expect(repository.hasBookingUsingCategory('56')).resolves.toBe(false);
            });
        });
    });
}
