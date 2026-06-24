import { beforeEach, describe, expect, it } from 'vitest';

import { BookingStatus, type Booking } from '../../../src/domain/Booking';
import { InMemoryOperatorNotifier } from '../../../src/infrastructure/InMemoryOperatorNotifier';
import { CENTRO, POCITOS } from '../../fixtures/geoLocations';

function booking(id: string): Booking {
    return {
        id,
        customerId: 'cust-1',
        companyId: null,
        origin: CENTRO,
        destination: POCITOS,
        date: new Date('2026-06-01T12:00:00Z'),
        inferredCategoryId: null,
        goods: [],
        status: BookingStatus.RequiresManualClassification,
        cost: null,
        createdAt: new Date('2026-01-01T12:00:00Z'),
    };
}

let notifier: InMemoryOperatorNotifier;

beforeEach(() => {
    notifier = new InMemoryOperatorNotifier();
});

describe('InMemoryOperatorNotifier', () => {
    it('starts with no pending notifications', () => {
        expect(notifier.pending).toHaveLength(0);
    });

    it('enqueues a notification with the booking id', async () => {
        await notifier.notifyUnclassifiedBooking(booking('booking-1'));

        expect(notifier.pending).toHaveLength(1);
        expect(notifier.pending[0]?.bookingId).toBe('booking-1');
        expect(notifier.pending[0]?.receivedAt).toBeInstanceOf(Date);
    });

    it('keeps every escalated booking in order', async () => {
        await notifier.notifyUnclassifiedBooking(booking('booking-1'));
        await notifier.notifyUnclassifiedBooking(booking('booking-2'));

        expect(notifier.pending.map((notification) => notification.bookingId)).toEqual([
            'booking-1',
            'booking-2',
        ]);
    });
});
