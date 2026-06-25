import type { LlmProvider } from '@move/filters';
import type { Logger } from '@move/shared/application';
import { logExternalCall, type MoveMetricsRegistry } from '@move/shared/infrastructure';

/** Wraps an LLM provider with external-call logging and latency metrics (R4). */
export class ObservedLlmProvider implements LlmProvider {
    constructor(
        private readonly inner: LlmProvider,
        private readonly logger: Logger,
        private readonly metrics: MoveMetricsRegistry,
        private readonly target = 'ollama'
    ) {}

    complete(prompt: string): Promise<string> {
        return logExternalCall(
            this.logger,
            this.metrics,
            { target: this.target, operation: 'generate' },
            () => this.inner.complete(prompt)
        );
    }
}
