import { beforeEach, describe, expect, it } from 'vitest';

import { QueryBookingsPendingClassification } from '../../../src/application/QueryBookingsPendingClassification';
import { BookingStatus } from '../../../src/domain/Booking';
import { InMemoryBookingRepository } from '../../../src/infrastructure/InMemoryBookingRepository';
import { sampleBooking } from '../../shared/bookingRepository.contract';

describe('QueryBookingsPendingClassification', () => {
    let repository: InMemoryBookingRepository;
    let useCase: QueryBookingsPendingClassification;

    beforeEach(() => {
        repository = new InMemoryBookingRepository();
        useCase = new QueryBookingsPendingClassification({ repository });
    });

    it('returns only bookings that require manual classification', async () => {
        await repository.save(
            sampleBooking({ id: 'pending', status: BookingStatus.RequiresManualClassification })
        );
        await repository.save(
            sampleBooking({ id: 'ready', status: BookingStatus.ReadyForPayment })
        );

        const result = await useCase.list();

        expect(result.map((booking) => booking.id)).toEqual(['pending']);
    });
});
