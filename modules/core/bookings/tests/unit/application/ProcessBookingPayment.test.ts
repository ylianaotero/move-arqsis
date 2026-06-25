import { beforeEach, describe, expect, it } from 'vitest';

import { ProcessBookingPayment } from '../../../src/application/ProcessBookingPayment';
import { BookingStatus, type Booking } from '../../../src/domain/Booking';
import { BookingNotFoundError, BookingStateConflictError } from '../../../src/domain/errors';
import { InMemoryBookingRepository } from '../../../src/infrastructure/InMemoryBookingRepository';
import type { PaymentServiceClient, ProcessPaymentInput, ProcessPaymentResponse } from '../../../src/application/ports/PaymentServiceClient';

let repository: InMemoryBookingRepository;
let paymentClient: PaymentServiceClient;
let processPaymentCalls: ProcessPaymentInput[];
let nextPaymentResponse: ProcessPaymentResponse;

function build(): ProcessBookingPayment {
    return new ProcessBookingPayment({
        repository,
        paymentClient,
    });
}

function createReadyBooking(id: string, customerId: string, cost: number | null): Booking {
    return {
        id,
        customerId,
        origin: { latitude: 0, longitude: 0 },
        destination: { latitude: 1, longitude: 1 },
        date: new Date(),
        inferredCategoryId: 'cat-1',
        goods: [],
        status: BookingStatus.ReadyForPayment,
        cost,
        createdAt: new Date(),
        updatedAt: new Date(),
    };
}

beforeEach(() => {
    repository = new InMemoryBookingRepository();
    processPaymentCalls = [];
    nextPaymentResponse = {
        id: 'pay-1',
        status: 'APPROVED',
        operationMessage: 'Approved',
        externalId: 'ext-1'
    };
    paymentClient = {
        processPayment: async (input) => {
            processPaymentCalls.push(input);
            return nextPaymentResponse;
        }
    };
});

describe('ProcessBookingPayment', () => {
    it('processes payment successfully for a ready booking', async () => {
        const booking = createReadyBooking('b-1', 'c-1', 100);
        await repository.save(booking);

        const response = await build().execute({
            bookingId: 'b-1',
            customerId: 'c-1',
            paymentMethodId: 'pm-1'
        });

        expect(response).toEqual(nextPaymentResponse);
        expect(processPaymentCalls).toHaveLength(1);
        expect(processPaymentCalls[0]).toEqual({
            amount: 100,
            currency: 'USD',
            customId: 'b-1',
            paymentMethodId: 'pm-1'
        });
        
        // Ensure it did not update the booking status synchronously
        const updatedBooking = await repository.findById('b-1');
        expect(updatedBooking?.status).toBe(BookingStatus.ReadyForPayment);
    });

    it('throws BookingNotFoundError if the booking does not exist', async () => {
        await expect(
            build().execute({ bookingId: 'non-existent', customerId: 'c-1', paymentMethodId: 'pm-1' })
        ).rejects.toBeInstanceOf(BookingNotFoundError);
    });

    it('throws BookingNotFoundError if the booking belongs to another customer', async () => {
        const booking = createReadyBooking('b-1', 'c-1', 100);
        await repository.save(booking);

        await expect(
            build().execute({ bookingId: 'b-1', customerId: 'c-2', paymentMethodId: 'pm-1' })
        ).rejects.toBeInstanceOf(BookingNotFoundError);
    });

    it('throws BookingStateConflictError if the booking is not ReadyForPayment', async () => {
        const booking = createReadyBooking('b-1', 'c-1', 100);
        booking.status = BookingStatus.PendingClassification;
        await repository.save(booking);

        await expect(
            build().execute({ bookingId: 'b-1', customerId: 'c-1', paymentMethodId: 'pm-1' })
        ).rejects.toBeInstanceOf(BookingStateConflictError);
    });

    it('throws BookingStateConflictError if the booking cost is null', async () => {
        const booking = createReadyBooking('b-1', 'c-1', null);
        await repository.save(booking);

        await expect(
            build().execute({ bookingId: 'b-1', customerId: 'c-1', paymentMethodId: 'pm-1' })
        ).rejects.toBeInstanceOf(BookingStateConflictError);
    });
});
