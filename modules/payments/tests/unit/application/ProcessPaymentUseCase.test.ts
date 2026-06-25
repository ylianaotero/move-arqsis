import { describe, it, expect, beforeEach } from 'vitest';
import { ProcessPaymentUseCase } from '../../../src/application/ProcessPaymentUseCase';
import { PaymentStatus } from '../../../src/domain/Payment';
import type { PaymentRepository } from '../../../src/domain/PaymentRepository';
import type { PaymentGateway } from '../../../src/domain/PaymentGateway';
import type { EventPublisher } from '@move/shared/application';

let repository: PaymentRepository;
let gateway: PaymentGateway;
let published: Array<{ topic: string; payload: unknown }>;

const mockRepository = () => {
    const payments = new Map<string, any>();
    return {
        save: async (payment: any) => { payments.set(payment.id, payment); },
        update: async (payment: any) => { payments.set(payment.id, payment); },
        findById: async (id: string) => payments.get(id) || null,
        findByCustomId: async (customId: string) => Array.from(payments.values()).find(p => p.customId === customId) || null,
    };
};

beforeEach(() => {
    repository = mockRepository();
    gateway = {
        processPayment: async () => ({ status: PaymentStatus.APPROVED, externalId: 'ext-1' }),
    };
    published = [];
});

function build(eventPublisher?: EventPublisher) {
    return new ProcessPaymentUseCase(repository, gateway, eventPublisher);
}

describe('ProcessPaymentUseCase', () => {
    it('creates a payment and marks it as APPROVED if gateway approves', async () => {
        const useCase = build();
        const result = await useCase.execute({
            amount: 100,
            currency: 'usd',
            customId: 'booking-1',
            paymentMethodId: 'pm_1',
        });

        expect(result.status).toBe(PaymentStatus.APPROVED);
        expect(result.externalId).toBe('ext-1');
        
        const saved = await repository.findById(result.id!);
        expect(saved).toBeDefined();
        expect(saved!.status).toBe(PaymentStatus.APPROVED);
        expect(saved!.currency).toBe('USD');
    });

    it('publishes payment.updated when gateway approves', async () => {
        const eventPublisher: EventPublisher = {
            publish: async (event) => {
                published.push({ topic: event.topic, payload: event.payload });
            },
            close: async () => {},
        };
        const useCase = build(eventPublisher);
        await useCase.execute({
            amount: 100,
            currency: 'usd',
            customId: 'booking-1',
            paymentMethodId: 'pm_1',
        });

        expect(published).toHaveLength(1);
        expect(published[0]?.topic).toBe('payment.updated');
        expect(published[0]?.payload).toMatchObject({
            customId: 'booking-1',
            status: PaymentStatus.APPROVED,
        });
    });

    it('marks payment as REJECTED if gateway rejects', async () => {
        gateway.processPayment = async () => ({ status: PaymentStatus.REJECTED, operationMessage: 'Card declined' });
        
        const useCase = build();
        const result = await useCase.execute({
            amount: 100,
            currency: 'usd',
            customId: 'booking-1',
        });

        expect(result.status).toBe(PaymentStatus.REJECTED);
        expect(result.operationMessage).toBe('Card declined');
        
        const saved = await repository.findById(result.id!);
        expect(saved!.status).toBe(PaymentStatus.REJECTED);
    });

    it('marks payment as PENDING if gateway requires action', async () => {
        gateway.processPayment = async () => ({ status: PaymentStatus.PENDING, externalId: 'pi_123', clientSecret: 'sec_123' });
        
        const useCase = build();
        const result = await useCase.execute({
            amount: 100,
            currency: 'usd',
            customId: 'booking-1',
        });

        expect(result.status).toBe(PaymentStatus.PENDING);
        expect(result.clientSecret).toBe('sec_123');
        expect(result.externalId).toBe('pi_123');
        
        const saved = await repository.findById(result.id!);
        expect(saved!.status).toBe(PaymentStatus.PENDING);
    });

    it('marks payment as ERROR if gateway throws an error', async () => {
        gateway.processPayment = async () => { throw new Error('Network error'); };
        
        const useCase = build();
        const result = await useCase.execute({
            amount: 100,
            currency: 'usd',
            customId: 'booking-1',
        });

        expect(result.status).toBe(PaymentStatus.ERROR);
        expect(result.operationMessage).toBe('Network error');
        
        const saved = await repository.findById(result.id!);
        expect(saved!.status).toBe(PaymentStatus.ERROR);
    });
});
