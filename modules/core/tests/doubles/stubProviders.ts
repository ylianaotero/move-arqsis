import type { PaymentServiceClient } from '@move/bookings';
import type { EmbeddingProvider, LlmProvider } from '@move/filters';

/** EmbeddingProvider de prueba: vector fijo, sin red ni modelos. */
export function createStubEmbeddingProvider(vector: number[] = [1, 0]): EmbeddingProvider {
    return {
        embed: async () => vector,
    };
}

/** LlmProvider de prueba: responde siempre el mismo texto, sin Ollama. */
export function createStubLlmProvider(response = 'NONE'): LlmProvider {
    return {
        complete: async () => response,
    };
}

/** PaymentServiceClient stub for wiring tests without HTTP. */
export function createStubPaymentClient(): PaymentServiceClient {
    return {
        processPayment: async () => ({
            id: 'pay-stub',
            status: 'APPROVED',
            operationMessage: 'stub',
            externalId: null,
        }),
    };
}
