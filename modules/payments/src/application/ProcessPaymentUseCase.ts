import type { EventPublisher } from '@move/shared/application';
import { randomUUID } from 'crypto';

import { Payment, PaymentStatus } from '../domain/Payment';
import { PaymentGateway } from '../domain/PaymentGateway';
import { PaymentRepository } from '../domain/PaymentRepository';
import { publishPaymentUpdated } from './publishPaymentUpdated';

export interface ProcessPaymentCommand {
    amount: number;
    currency: string;
    paymentMethodId?: string;
    customId: string;
}

export interface ProcessPaymentResponse {
    id: string;
    status: PaymentStatus;
    clientSecret?: string;
    operationMessage?: string;
    externalId?: string;
}

export class ProcessPaymentUseCase {
    constructor(
        private readonly paymentRepository: PaymentRepository,
        private readonly paymentGateway: PaymentGateway,
        private readonly eventPublisher?: EventPublisher
    ) {}

    async execute(command: ProcessPaymentCommand): Promise<ProcessPaymentResponse> {
        // 1. Crear entidad Payment en estado CREATED
        const payment = Payment.create({
            id: randomUUID(),
            amount: command.amount,
            currency: command.currency.toUpperCase(),
            customId: command.customId,
            paymentMethodId: command.paymentMethodId,
        });

        await this.paymentRepository.save(payment);

        try {
            // 2. Procesar el pago a través del gateway
            const result = await this.paymentGateway.processPayment({
                amount: payment.amount,
                currency: payment.currency,
                customId: payment.customId,
                paymentMethodId: payment.paymentMethodId,
            });

            // 3. Actualizar la entidad en base a la respuesta
            switch (result.status) {
                case PaymentStatus.APPROVED:
                    payment.markAsApproved(result.externalId || '', 'Payment approved synchronously');
                    break;
                case PaymentStatus.REJECTED:
                    payment.markAsRejected(result.operationMessage || 'Payment rejected', result.externalId);
                    break;
                case PaymentStatus.PENDING:
                    payment.markAsPending(result.externalId || '');
                    break;
                case PaymentStatus.ERROR:
                    payment.markAsError(result.operationMessage || 'Error processing payment');
                    break;
                default:
                    payment.markAsError('Unknown payment status received');
            }

            // 4. Guardar el estado final/actualizado en BD
            await this.paymentRepository.update(payment);
            await publishPaymentUpdated(this.eventPublisher, payment);

            return {
                id: payment.id,
                status: payment.status,
                clientSecret: result.clientSecret,
                operationMessage: payment.operationMessage,
                externalId: payment.externalId,
            };
        } catch (error: any) {
            payment.markAsError(error.message || 'Unexpected error processing payment');
            await this.paymentRepository.update(payment);
            return {
                id: payment.id,
                status: payment.status,
                operationMessage: payment.operationMessage,
            };
        }
    }
}
