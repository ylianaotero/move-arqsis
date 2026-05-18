import type { LlmProvider } from '../../src/classification/llm/LlmProvider';

export type StubLlmResponder = string | ((prompt: string) => string | Promise<string>);

/**
 * Doble de prueba para {@link LlmProvider} (sin Ollama en ejecución).
 */
export function createStubLlmProvider(responder: StubLlmResponder): LlmProvider {
    return {
        async complete(prompt: string): Promise<string> {
            if (typeof responder === 'function') {
                return responder(prompt);
            }
            return responder;
        },
    };
}
