import Stripe from 'stripe';
import type { Logger } from '@move/shared/application';
import { logExternalCall, type MoveMetricsRegistry } from '@move/shared/infrastructure';
import { PaymentGateway, ProcessPaymentRequest, ProcessPaymentResult } from '../../domain/PaymentGateway';
import { PaymentStatus } from '../../domain/Payment';

export interface StripePaymentAdapterOptions {
    logger?: Logger;
    metrics?: MoveMetricsRegistry;
}

export class StripePaymentAdapter implements PaymentGateway {
    private stripe: Stripe;

    constructor(secretKey: string, private readonly options: StripePaymentAdapterOptions = {}) {
        this.stripe = new Stripe(secretKey, {
            apiVersion: '2025-02-24.acacia',
        });
    }

    async processPayment(request: ProcessPaymentRequest): Promise<ProcessPaymentResult> {
        try {
            const result = await this.callStripe(request);
            return result;
        } catch (error: any) {
            if (this.options.logger) {
                this.options.logger.error({ target: 'stripe', err: error }, 'stripe payment failed');
            } else {
                console.error('Stripe Error:', error);
            }
            if (error.type === 'StripeCardError') {
                return {
                    status: PaymentStatus.REJECTED,
                    externalId: error.payment_intent?.id,
                    operationMessage: error.message || 'Card declined',
                };
            }

            return {
                status: PaymentStatus.ERROR,
                operationMessage: error.message || 'Error communicating with Stripe',
            };
        }
    }

    private async callStripe(request: ProcessPaymentRequest): Promise<ProcessPaymentResult> {
        const execute = async () => {
            const amountInCents = Math.round(request.amount * 100);

            const params: Stripe.PaymentIntentCreateParams = {
                amount: amountInCents,
                currency: request.currency.toLowerCase(),
                metadata: {
                    customId: request.customId,
                },
            };

            if (request.paymentMethodId) {
                params.payment_method = request.paymentMethodId;
                params.confirm = true;
                params.payment_method_types = ['card'];
            } else {
                params.automatic_payment_methods = {
                    enabled: true,
                    allow_redirects: 'never',
                };
            }

            const paymentIntent = await this.stripe.paymentIntents.create(params);
            return this.mapStripeStatusToPaymentResult(paymentIntent);
        };

        if (this.options.logger && this.options.metrics) {
            return logExternalCall(
                this.options.logger,
                this.options.metrics,
                { target: 'stripe', operation: 'payment_intents.create' },
                execute
            );
        }

        return execute();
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
