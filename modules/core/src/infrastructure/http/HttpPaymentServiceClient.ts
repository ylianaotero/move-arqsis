import type {
    PaymentServiceClient,
    ProcessPaymentInput,
    ProcessPaymentResponse,
} from '@move/bookings';

export class HttpPaymentServiceClient implements PaymentServiceClient {
    constructor(private readonly baseUrl: string) {}

    async processPayment(input: ProcessPaymentInput): Promise<ProcessPaymentResponse> {
        const response = await fetch(`${this.baseUrl}/payments/process`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(input),
        });

        if (!response.ok) {
            let errorMsg = 'Failed to process payment';
            try {
                const body = await response.json();
                if (body.error) {
                    errorMsg = body.error;
                }
            } catch {
                // ignore
            }
            throw new Error(`Payment service returned ${response.status}: ${errorMsg}`);
        }

        return await response.json();
    }
}
