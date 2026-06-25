import { PaymentStatus } from './Payment';

export interface ProcessPaymentRequest {
    amount: number;
    currency: string;
    paymentMethodId?: string;
    customId: string;
}

export interface ProcessPaymentResult {
    status: PaymentStatus;
    externalId?: string;
    clientSecret?: string;
    operationMessage?: string;
}

export interface PaymentGateway {
    processPayment(request: ProcessPaymentRequest): Promise<ProcessPaymentResult>;
}
