import type { LlmProvider } from './LlmProvider';

const DEFAULT_MODEL = 'llama3.2:1b';
const DEFAULT_TEMPERATURE = 0;

export type OllamaLlmProviderConfig = {
    baseUrl?: string;
};

type OllamaGenerateResponse = {
    response?: string;
};

/**
 * Client for Ollama (local generative AI via HTTP on localhost).
 * Requires Ollama running: https://ollama.com
 */
export class OllamaLlmProvider implements LlmProvider {
    private readonly baseUrl: string;
    private readonly model: string;

    constructor(config: OllamaLlmProviderConfig = {}) {
        this.baseUrl = (config.baseUrl ?? process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434').replace(
            /\/$/,
            ''
        );
        this.model = process.env.OLLAMA_MODEL ?? DEFAULT_MODEL;
    }

    async complete(prompt: string): Promise<string> {
        const response = await fetch(`${this.baseUrl}/api/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: this.model,
                prompt,
                stream: false,
                options: { temperature: DEFAULT_TEMPERATURE, num_predict: 16 },
            }),
        });

        if (!response.ok) {
            throw new Error(`Ollama respondió ${response.status} ${response.statusText}`);
        }

        const body = (await response.json()) as OllamaGenerateResponse;
        return body.response?.trim() ?? '';
    }
}
