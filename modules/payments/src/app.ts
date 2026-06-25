import express from 'express';
import { PaymentController } from './infrastructure/http/PaymentController';
import { StripeWebhookController } from './infrastructure/http/StripeWebhookController';
import { ProcessPaymentUseCase } from './application/ProcessPaymentUseCase';
import { PostgresPaymentRepository } from './infrastructure/db/PostgresPaymentRepository';
import { StripePaymentAdapter } from './infrastructure/stripe/StripePaymentAdapter';
import { RabbitMqEventPublisher } from '@move/shared/infrastructure';
import pg from 'pg';

export async function buildApp() {
    const app = express();

    // 1. Env vars
    const dbUrl = process.env.PAYMENTS_DATABASE_URL ?? process.env.DATABASE_URL;
    if (!dbUrl) throw new Error('PAYMENTS_DATABASE_URL or DATABASE_URL is required');

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY || 'sk_test_mock';
    const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_mock';
    const rabbitMqUrl = process.env.RABBITMQ_URL || 'amqp://localhost:5672';

    // 2. Dependencies
    const pool = new pg.Pool({ connectionString: dbUrl });
    const paymentRepository = new PostgresPaymentRepository(pool);
    const paymentGateway = new StripePaymentAdapter(stripeSecretKey);
    const processPaymentUseCase = new ProcessPaymentUseCase(paymentRepository, paymentGateway);

    const eventBus = new RabbitMqEventPublisher(rabbitMqUrl);

    // Controllers
    const paymentController = new PaymentController(processPaymentUseCase);
    const webhookController = new StripeWebhookController(stripeSecretKey, stripeWebhookSecret, paymentRepository, eventBus);

    // 3. Middlewares and Routes
    
    // Stripe webhook requires raw body
    app.post('/payments/webhook/stripe', express.raw({ type: 'application/json' }), (req, res) => webhookController.handle(req, res));
    
    // standard json body parser for other routes
    app.use(express.json());
    
    app.post('/payments/process', (req, res) => paymentController.process(req, res));

    app.get('/health', (req, res) => res.json({ status: 'ok' }));

    return { app, pool, eventBus };
}
