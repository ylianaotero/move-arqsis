import { beforeEach, describe, expect, it } from 'vitest';

import { QueryBookings } from '../../../src/application/QueryBookings';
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

        expect(result.map((b) => b.id)).toEqual(['new', 'old']);
    });

    it('filters by status', async () => {
        await repository.save(booking({ id: 'ready', status: BookingStatus.ReadyForPayment }));
        await repository.save(booking({ id: 'pending', status: BookingStatus.PendingClassification }));

        const result = await useCase.list({
            customerId: 'cust-1',
            status: BookingStatus.PendingClassification,
        });

        expect(result.map((b) => b.id)).toEqual(['pending']);
    });

    it('trims the customerId before querying', async () => {
        await repository.save(booking({ id: 'a', customerId: 'cust-1' }));

        const result = await useCase.list({ customerId: '  cust-1  ' });

        expect(result.map((b) => b.id)).toEqual(['a']);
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
