import { Request, Response } from 'express';
import Stripe from 'stripe';
import type { Logger } from '@move/shared/application';
import { PaymentRepository } from '../../domain/PaymentRepository';
import { PaymentStatus } from '../../domain/Payment';
import { EventPublisher } from '@move/shared/application';

export class StripeWebhookController {
    private stripe: Stripe;

    constructor(
        secretKey: string,
        private readonly webhookSecret: string,
        private readonly paymentRepository: PaymentRepository,
        private readonly eventBus: EventPublisher,
        private readonly logger?: Logger
    ) {
        this.stripe = new Stripe(secretKey, {
            apiVersion: '2025-02-24.acacia',
        });
    }

    async handle(req: Request, res: Response): Promise<void> {
        const sig = req.headers['stripe-signature'];
        if (!sig) {
            res.status(400).send('Missing stripe-signature header');
            return;
        }

        let event: Stripe.Event;

        try {
            // requires the raw body (Buffer) from express
            event = this.stripe.webhooks.constructEvent(req.body, sig, this.webhookSecret);
        } catch (err: any) {
            this.logger?.warn(
                { target: 'stripe', operation: 'webhook.verify', err: err.message },
                'webhook signature verification failed'
            );
            res.status(400).send(`Webhook Error: ${err.message}`);
            return;
        }

        try {
            if (event.type === 'payment_intent.succeeded') {
                const paymentIntent = event.data.object as Stripe.PaymentIntent;
                await this.updatePaymentStatus(paymentIntent.id, PaymentStatus.APPROVED, 'Payment approved via webhook');
            } else if (event.type === 'payment_intent.payment_failed') {
                const paymentIntent = event.data.object as Stripe.PaymentIntent;
                await this.updatePaymentStatus(paymentIntent.id, PaymentStatus.REJECTED, 'Payment failed via webhook');
            }

            this.logger?.info(
                { target: 'stripe', operation: 'webhook', eventType: event.type },
                'stripe webhook processed'
            );
            res.json({ received: true });
        } catch (error: any) {
            this.logger?.error(
                { target: 'stripe', operation: 'webhook', err: error?.message ?? error },
                'webhook processing failed'
            );
            res.status(500).send('Internal server error processing webhook');
        }
    }

    private async updatePaymentStatus(externalId: string, status: PaymentStatus, message: string) {
        const payment = await this.paymentRepository.findByExternalId(externalId);
        if (!payment) {
            this.logger?.warn({ externalId }, 'payment not found for stripe webhook');
            return;
        }

        if (status === PaymentStatus.APPROVED) {
            payment.markAsApproved(externalId);
        } else if (status === PaymentStatus.REJECTED) {
            payment.markAsRejected(message, externalId);
        }

        await this.paymentRepository.update(payment);

        // Publish event to RabbitMQ for core/bookings to know
        await this.eventBus.publish({
            topic: 'payment.updated', 
            payload: {
                paymentId: payment.id,
                customId: payment.customId,
                status: payment.status,
                externalId: payment.externalId,
                operationMessage: payment.operationMessage
            },
            occurredAt: new Date()
        });
    }
}
