import { BookingStatus, type Booking } from '../domain/Booking';
import { BookingNotFoundError, BookingStateConflictError } from '../domain/errors';
import type { BookingRepository } from './ports/BookingRepository';
import type { PaymentServiceClient, ProcessPaymentResponse } from './ports/PaymentServiceClient';

export interface ProcessBookingPaymentInput {
    bookingId: string;
    customerId: string;
    paymentMethodId: string;
}

export interface ProcessBookingPaymentDeps {
    repository: BookingRepository;
    paymentClient: PaymentServiceClient;
}

export class ProcessBookingPayment {
    constructor(private readonly deps: ProcessBookingPaymentDeps) {}

    async execute(input: ProcessBookingPaymentInput): Promise<ProcessPaymentResponse> {
        const booking = await this.deps.repository.findById(input.bookingId.trim());
        
        if (!booking) {
            throw new BookingNotFoundError();
        }
        
        // Ensure the booking belongs to the customer
        if (booking.customerId !== input.customerId) {
            throw new BookingNotFoundError(); // We throw not found to avoid leaking booking existence
        }

        if (booking.status !== BookingStatus.ReadyForPayment) {
            throw new BookingStateConflictError(
                `Cannot process payment for booking in status ${booking.status}. Expected ${BookingStatus.ReadyForPayment}.`
            );
        }

        if (booking.cost === null || booking.cost === undefined) {
            throw new BookingStateConflictError('Booking cost is not defined.');
        }

        const response = await this.deps.paymentClient.processPayment({
            amount: booking.cost,
            currency: 'USD',
            customId: booking.id,
            paymentMethodId: input.paymentMethodId,
        });

        // We do NOT update the booking status to PAID here.
        // We wait for the asynchronous event 'payment.updated' to arrive via RabbitMQ.
        // This ensures the behavior is consistent whether the payment succeeds synchronously
        // or asynchronously via a webhook.

        return response;
    }
}
