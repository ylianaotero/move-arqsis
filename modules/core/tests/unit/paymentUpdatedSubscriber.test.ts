import { beforeEach, describe, expect, it } from 'vitest';

import { registerPaymentUpdatedHandler, type PaymentUpdatedPayload } from '../../src/bootstrap/PaymentUpdatedSubscriber';
import { BookingStatus, type Booking } from '@move/bookings/src/domain/Booking';
import { InMemoryBookingRepository } from '@move/bookings/src/infrastructure/InMemoryBookingRepository';
import { BOOKING_READY_FOR_TRANSFER } from '@move/shared/domain';

let repository: InMemoryBookingRepository;
let publishedEvents: any[];
let subscribedHandler: ((event: { payload: PaymentUpdatedPayload }) => Promise<void>) | null;

const eventSubscriber = {
    subscribe: <T>(eventName: string, handler: (event: { payload: T }) => Promise<void>) => {
        if (eventName === 'payment.updated') {
            subscribedHandler = handler as any;
        }
    }
} as any;

const eventPublisher = {
    publish: async (event: any) => {
        publishedEvents.push(event);
    }
} as any;

const categorySnapshotProvider = {
    snapshotsForCategoryIds: async (categoryIds: readonly string[]) =>
        categoryIds.map((categoryId) => ({
            categoryId,
            requiresRefrigeration: false,
            allowedVehicleTypes: [] as string[],
            generatesAlerts: false,
        })),
} as any;

function createBooking(id: string, status: BookingStatus): Booking {
    return {
        id,
        customerId: 'c-1',
        origin: { latitude: 0, longitude: 0 },
        destination: { latitude: 1, longitude: 1 },
        date: new Date(),
        inferredCategoryId: 'cat-1',
        goods: [{ description: 'Monitor', categoryId: 'cat-1' }],
        status,
        cost: 100,
        createdAt: new Date(),
        updatedAt: new Date(),
    };
}

beforeEach(() => {
    repository = new InMemoryBookingRepository();
    publishedEvents = [];
    subscribedHandler = null;
    
    registerPaymentUpdatedHandler(
        eventSubscriber,
        repository,
        eventPublisher,
        categorySnapshotProvider
    );
});

describe('PaymentUpdatedSubscriber', () => {
    it('marks booking as paid and publishes ready for transfer when payment is approved', async () => {
        const booking = createBooking('b-1', BookingStatus.ReadyForPayment);
        await repository.save(booking);

        await subscribedHandler!({
            payload: {
                paymentId: 'pay-1',
                customId: 'b-1',
                status: 'APPROVED',
                operationMessage: 'Approved',
            }
        });

        const updatedBooking = await repository.findById('b-1');
        expect(updatedBooking?.status).toBe(BookingStatus.Paid);

        expect(publishedEvents).toHaveLength(1);
        expect(publishedEvents[0].topic).toBe(BOOKING_READY_FOR_TRANSFER);
        expect(publishedEvents[0].payload).toMatchObject({
            bookingId: 'b-1',
            customerId: 'c-1',
        });
    });

    it('ignores the event if status is not APPROVED', async () => {
        const booking = createBooking('b-1', BookingStatus.ReadyForPayment);
        await repository.save(booking);

        await subscribedHandler!({
            payload: {
                paymentId: 'pay-1',
                customId: 'b-1',
                status: 'REJECTED',
                operationMessage: 'Declined',
            }
        });

        const updatedBooking = await repository.findById('b-1');
        expect(updatedBooking?.status).toBe(BookingStatus.ReadyForPayment);
        expect(publishedEvents).toHaveLength(0);
    });

    it('ignores the event if customId is null', async () => {
        await subscribedHandler!({
            payload: {
                paymentId: 'pay-1',
                customId: null,
                status: 'APPROVED',
                operationMessage: 'Approved',
            }
        });

        expect(publishedEvents).toHaveLength(0);
    });

    it('ignores the event if booking is not found', async () => {
        await subscribedHandler!({
            payload: {
                paymentId: 'pay-1',
                customId: 'non-existent',
                status: 'APPROVED',
                operationMessage: 'Approved',
            }
        });

        expect(publishedEvents).toHaveLength(0);
    });

    it('ignores the event if booking is not READY_FOR_PAYMENT', async () => {
        const booking = createBooking('b-1', BookingStatus.PendingClassification);
        await repository.save(booking);

        await subscribedHandler!({
            payload: {
                paymentId: 'pay-1',
                customId: 'b-1',
                status: 'APPROVED',
                operationMessage: 'Approved',
            }
        });

        const updatedBooking = await repository.findById('b-1');
        expect(updatedBooking?.status).toBe(BookingStatus.PendingClassification);
        expect(publishedEvents).toHaveLength(0);
    });
});
