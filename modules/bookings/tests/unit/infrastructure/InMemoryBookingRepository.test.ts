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
});
