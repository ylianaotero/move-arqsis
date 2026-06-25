import Stripe from 'stripe';
import { PaymentGateway, ProcessPaymentRequest, ProcessPaymentResult } from '../../domain/PaymentGateway';
import { PaymentStatus } from '../../domain/Payment';

export class StripePaymentAdapter implements PaymentGateway {
    private stripe: Stripe;

    constructor(secretKey: string) {
        this.stripe = new Stripe(secretKey, {
            apiVersion: '2025-02-24.acacia',
        });
    }

    async processPayment(request: ProcessPaymentRequest): Promise<ProcessPaymentResult> {
        try {
            // Convert amount to cents (Stripe requires integer amounts in the smallest currency unit)
            const amountInCents = Math.round(request.amount * 100);

            const params: Stripe.PaymentIntentCreateParams = {
                amount: amountInCents,
                currency: request.currency.toLowerCase(),
                metadata: {
                    customId: request.customId
                }
            };

            // If a payment method is provided, attempt to confirm synchronously (e.g. for testing)
            if (request.paymentMethodId) {
                params.payment_method = request.paymentMethodId;
                params.confirm = true;
                params.automatic_payment_methods = {
                    enabled: true,
                    allow_redirects: 'never'
                };
            }

            const paymentIntent = await this.stripe.paymentIntents.create(params);

            return this.mapStripeStatusToPaymentResult(paymentIntent);

        } catch (error: any) {
            console.error('Stripe Error:', error);
            // Check if it's a card error (declined)
            if (error.type === 'StripeCardError') {
                return {
                    status: PaymentStatus.REJECTED,
                    externalId: error.payment_intent?.id,
                    operationMessage: error.message || 'Card declined'
                };
            }

            // Other errors (network, API, etc.)
            return {
                status: PaymentStatus.ERROR,
                operationMessage: error.message || 'Error communicating with Stripe'
            };
        }
    }

    private mapStripeStatusToPaymentResult(paymentIntent: Stripe.PaymentIntent): ProcessPaymentResult {
        switch (paymentIntent.status) {
            case 'succeeded':
                return {
                    status: PaymentStatus.APPROVED,
                    externalId: paymentIntent.id,
                };
            case 'requires_payment_method':
            case 'requires_confirmation':
            case 'requires_action':
                return {
                    status: PaymentStatus.PENDING,
                    externalId: paymentIntent.id,
                    clientSecret: paymentIntent.client_secret || undefined,
                };
            case 'canceled':
                return {
                    status: PaymentStatus.REJECTED,
                    externalId: paymentIntent.id,
                    operationMessage: 'Payment intent canceled'
                };
            default:
                return {
                    status: PaymentStatus.ERROR,
                    externalId: paymentIntent.id,
                    operationMessage: `Unexpected Stripe status: ${paymentIntent.status}`
                };
        }
    }
}
