import { beforeEach, describe, expect, it } from 'vitest';

import { QueryBookings, MAX_BOOKING_QUERY_LIMIT } from '../../../src/application/QueryBookings';
import { encodeBookingCursor } from '../../../src/application/bookingCursor';
import { BookingNotFoundError, BookingValidationError } from '../../../src/domain/errors';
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
let useCase: QueryBookings;

beforeEach(() => {
    repository = new InMemoryBookingRepository();
    useCase = new QueryBookings({ repository });
});

describe('QueryBookings.list', () => {
    it('returns the bookings of the given customer ordered by createdAt desc', async () => {
        await repository.save(booking({ id: 'old', createdAt: new Date('2026-01-01T12:00:00Z') }));
        await repository.save(booking({ id: 'new', createdAt: new Date('2026-02-01T12:00:00Z') }));
        await repository.save(booking({ id: 'other', customerId: 'cust-2' }));

        const result = await useCase.list({ customerId: 'cust-1' });

        expect(result.items.map((b) => b.id)).toEqual(['new', 'old']);
    });

    it('filters by status', async () => {
        await repository.save(booking({ id: 'ready', status: BookingStatus.ReadyForPayment }));
        await repository.save(booking({ id: 'pending', status: BookingStatus.PendingClassification }));

        const result = await useCase.list({
            customerId: 'cust-1',
            status: BookingStatus.PendingClassification,
        });

        expect(result.items.map((b) => b.id)).toEqual(['pending']);
    });

    it('trims the customerId before querying', async () => {
        await repository.save(booking({ id: 'a', customerId: 'cust-1' }));

        const result = await useCase.list({ customerId: '  cust-1  ' });

        expect(result.items.map((b) => b.id)).toEqual(['a']);
    });

    it('rejects a missing customerId', async () => {
        await expect(useCase.list({ customerId: '   ' })).rejects.toBeInstanceOf(
            BookingValidationError
        );
    });

    it('rejects an inverted transport-date range', async () => {
        await expect(
            useCase.list({
                customerId: 'cust-1',
                dateFrom: new Date('2026-06-30T00:00:00Z'),
                dateTo: new Date('2026-06-01T00:00:00Z'),
            })
        ).rejects.toBeInstanceOf(BookingValidationError);
    });

    it('rejects an inverted creation-date range', async () => {
        await expect(
            useCase.list({
                customerId: 'cust-1',
                createdFrom: new Date('2026-03-01T00:00:00Z'),
                createdTo: new Date('2026-01-01T00:00:00Z'),
            })
        ).rejects.toBeInstanceOf(BookingValidationError);
    });

    it('defaults limit to 50', async () => {
        for (let index = 0; index < 51; index++) {
            await repository.save(
                booking({
                    id: `booking-${String(index).padStart(2, '0')}`,
                    createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)),
                })
            );
        }

        const result = await useCase.list({ customerId: 'cust-1' });

        expect(result.items).toHaveLength(50);
        expect(result.nextCursor).not.toBeNull();
    });

    it('rejects limits outside the allowed range', async () => {
        await expect(useCase.list({ customerId: 'cust-1', limit: 0 })).rejects.toBeInstanceOf(
            BookingValidationError
        );
        await expect(
            useCase.list({ customerId: 'cust-1', limit: MAX_BOOKING_QUERY_LIMIT + 1 })
        ).rejects.toBeInstanceOf(BookingValidationError);
    });

    it('rejects an invalid cursor', async () => {
        await expect(
            useCase.list({ customerId: 'cust-1', cursor: 'not-a-valid-cursor' })
        ).rejects.toBeInstanceOf(BookingValidationError);
    });

    it('returns the next page when a cursor is provided', async () => {
        const older = new Date('2026-01-01T12:00:00Z');
        const newer = new Date('2026-02-01T12:00:00Z');
        await repository.save(booking({ id: 'older', createdAt: older }));
        await repository.save(booking({ id: 'newer', createdAt: newer }));

        const firstPage = await useCase.list({ customerId: 'cust-1', limit: 1 });
        expect(firstPage.items.map((item) => item.id)).toEqual(['newer']);
        expect(firstPage.nextCursor).toBe(encodeBookingCursor({ id: 'newer', createdAt: newer }));

        const secondPage = await useCase.list({
            customerId: 'cust-1',
            limit: 1,
            cursor: firstPage.nextCursor ?? undefined,
        });

        expect(secondPage.items.map((item) => item.id)).toEqual(['older']);
        expect(secondPage.nextCursor).toBeNull();
    });
});

describe('QueryBookings.getById', () => {
    it('returns the booking when it exists', async () => {
        await repository.save(booking({ id: 'booking-9' }));

        await expect(useCase.getById('booking-9')).resolves.toMatchObject({ id: 'booking-9' });
    });

    it('throws BookingNotFoundError when the booking does not exist', async () => {
        await expect(useCase.getById('missing')).rejects.toBeInstanceOf(BookingNotFoundError);
    });

    it('rejects an empty id', async () => {
        await expect(useCase.getById('   ')).rejects.toBeInstanceOf(BookingValidationError);
    });
});
