import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StripePaymentAdapter } from '../../../src/infrastructure/stripe/StripePaymentAdapter';
import { PaymentStatus } from '../../../src/domain/Payment';
import Stripe from 'stripe';

vi.mock('stripe');

describe('StripePaymentAdapter', () => {
    let adapter: StripePaymentAdapter;
    let createMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        vi.clearAllMocks();
        createMock = vi.fn();
        (Stripe as any).mockImplementation(() => ({
            paymentIntents: {
                create: createMock,
            },
        }));

        adapter = new StripePaymentAdapter('sk_test_123');
    });

    it('creates a payment intent without confirmation if no paymentMethodId is provided', async () => {
        createMock.mockResolvedValue({
            id: 'pi_123',
            status: 'requires_payment_method',
            client_secret: 'sec_123',
        });

        const result = await adapter.processPayment({
            amount: 10.50,
            currency: 'USD',
            customId: 'booking-1',
        });

        expect(createMock).toHaveBeenCalledWith({
            amount: 1050,
            currency: 'usd',
            metadata: { customId: 'booking-1' },
            automatic_payment_methods: {
                enabled: true,
                allow_redirects: 'never',
            },
        });

        expect(result.status).toBe(PaymentStatus.PENDING);
        expect(result.externalId).toBe('pi_123');
        expect(result.clientSecret).toBe('sec_123');
    });

    it('creates and confirms a payment intent if paymentMethodId is provided', async () => {
        createMock.mockResolvedValue({
            id: 'pi_123',
            status: 'succeeded',
        });

        const result = await adapter.processPayment({
            amount: 10.50,
            currency: 'USD',
            customId: 'booking-1',
            paymentMethodId: 'pm_123',
        });

        expect(createMock).toHaveBeenCalledWith({
            amount: 1050,
            currency: 'usd',
            metadata: { customId: 'booking-1' },
            payment_method: 'pm_123',
            confirm: true,
            payment_method_types: ['card'],
        });

        expect(result.status).toBe(PaymentStatus.APPROVED);
        expect(result.externalId).toBe('pi_123');
    });

    it('returns REJECTED status if Stripe throws a card error', async () => {
        const error = new Error('Your card has insufficient funds.');
        Object.assign(error, { type: 'StripeCardError', payment_intent: { id: 'pi_123' } });
        createMock.mockRejectedValue(error);

        const result = await adapter.processPayment({
            amount: 100,
            currency: 'USD',
            customId: 'booking-1',
            paymentMethodId: 'pm_fail',
        });

        expect(result.status).toBe(PaymentStatus.REJECTED);
        expect(result.externalId).toBe('pi_123');
        expect(result.operationMessage).toBe('Your card has insufficient funds.');
    });

    it('returns ERROR status if Stripe throws a network error', async () => {
        createMock.mockRejectedValue(new Error('Network error'));

        const result = await adapter.processPayment({
            amount: 100,
            currency: 'USD',
            customId: 'booking-1',
        });

        expect(result.status).toBe(PaymentStatus.ERROR);
        expect(result.operationMessage).toBe('Network error');
    });

    it('returns REJECTED status if payment intent is canceled', async () => {
        createMock.mockResolvedValue({
            id: 'pi_123',
            status: 'canceled',
        });

        const result = await adapter.processPayment({
            amount: 100,
            currency: 'USD',
            customId: 'booking-1',
        });

        expect(result.status).toBe(PaymentStatus.REJECTED);
        expect(result.externalId).toBe('pi_123');
    });
    
    it('returns ERROR status for unknown Stripe statuses', async () => {
        createMock.mockResolvedValue({
            id: 'pi_123',
            status: 'unknown_status',
        });

        const result = await adapter.processPayment({
            amount: 100,
            currency: 'USD',
            customId: 'booking-1',
        });

        expect(result.status).toBe(PaymentStatus.ERROR);
        expect(result.externalId).toBe('pi_123');
    });
});
