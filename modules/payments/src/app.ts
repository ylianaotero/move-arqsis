import express from 'express';
import {
    ObservedEventPublisher,
    RabbitMqEventPublisher,
    setupServiceObservability,
} from '@move/shared/infrastructure';
import { PaymentController } from './infrastructure/http/PaymentController';
import { StripeWebhookController } from './infrastructure/http/StripeWebhookController';
import { ProcessPaymentUseCase } from './application/ProcessPaymentUseCase';
import { PostgresPaymentRepository } from './infrastructure/db/PostgresPaymentRepository';
import { StripePaymentAdapter } from './infrastructure/stripe/StripePaymentAdapter';
import pg from 'pg';

export async function buildApp() {
    const app = express();
    const observability = setupServiceObservability(app, 'payments');

    const dbUrl = process.env.PAYMENTS_DATABASE_URL ?? process.env.DATABASE_URL;
    if (!dbUrl) throw new Error('PAYMENTS_DATABASE_URL or DATABASE_URL is required');

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) {
        throw new Error('STRIPE_SECRET_KEY is required');
    }
    const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_mock';
    const rabbitMqUrl = process.env.RABBITMQ_URL || 'amqp://localhost:5672';

    const pool = new pg.Pool({ connectionString: dbUrl });
    const paymentRepository = new PostgresPaymentRepository(pool);

    const eventBus = new ObservedEventPublisher(
        new RabbitMqEventPublisher(rabbitMqUrl),
        observability.logger,
        observability.metrics
    );

    const paymentGateway = new StripePaymentAdapter(stripeSecretKey, {
        logger: observability.logger,
        metrics: observability.metrics,
    });
    const processPaymentUseCase = new ProcessPaymentUseCase(
        paymentRepository,
        paymentGateway,
        eventBus
    );

    const paymentController = new PaymentController(processPaymentUseCase, observability.logger);
    const webhookController = new StripeWebhookController(
        stripeSecretKey,
        stripeWebhookSecret,
        paymentRepository,
        eventBus,
        observability.logger
    );

    app.post(
        '/payments/webhook/stripe',
        express.raw({ type: 'application/json' }),
        (req, res) => webhookController.handle(req, res)
    );

    app.use(express.json());

    app.post('/payments/process', (req, res) => paymentController.process(req, res));

    app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'payments' }));

    return { app, pool, eventBus, observability };
}
