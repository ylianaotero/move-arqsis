export interface ProcessPaymentInput {
    amount: number;
    currency: string;
    customId: string;
    paymentMethodId: string;
}

export interface ProcessPaymentResponse {
    id: string;
    status: string;
    operationMessage: string;
    externalId: string | null;
}

export interface PaymentServiceClient {
    processPayment(input: ProcessPaymentInput): Promise<ProcessPaymentResponse>;
}
