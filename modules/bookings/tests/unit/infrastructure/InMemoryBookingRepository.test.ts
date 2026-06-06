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

    describe('existsByCategoryId', () => {
        it('returns true when the category is the inferred category of a booking', async () => {
            await repository.save(booking({ inferredCategoryId: '56', goods: [] }));

            await expect(repository.existsByCategoryId('56')).resolves.toBe(true);
        });

        it('returns true when the category is used by one of the goods', async () => {
            await repository.save(
                booking({
                    inferredCategoryId: null,
                    goods: [
                        { description: 'Sofa', categoryId: '12' },
                        { description: 'Mesa', categoryId: '34' },
                    ],
                }),
            );

            await expect(repository.existsByCategoryId('34')).resolves.toBe(true);
        });

        it('returns false when no booking references the category', async () => {
            await repository.save(
                booking({
                    inferredCategoryId: '56',
                    goods: [{ description: 'Sofa', categoryId: '12' }],
                }),
            );

            await expect(repository.existsByCategoryId('99')).resolves.toBe(false);
        });

        it('returns false when there are no bookings', async () => {
            await expect(repository.existsByCategoryId('56')).resolves.toBe(false);
        });
    });
});
