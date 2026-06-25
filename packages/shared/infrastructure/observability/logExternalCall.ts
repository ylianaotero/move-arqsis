import type { Logger } from '../../application/Logger';
import type { MoveMetricsRegistry } from './createMetricsRegistry';

export interface ExternalCallOptions {
    target: string;
    operation: string;
}

/**
 * Wraps an external dependency call with structured logs and latency metrics.
 */
export async function logExternalCall<T>(
    logger: Logger,
    metrics: MoveMetricsRegistry,
    options: ExternalCallOptions,
    fn: () => Promise<T>
): Promise<T> {
    const start = performance.now();

    try {
        const result = await fn();
        const durationMs = performance.now() - start;
        const durationSeconds = durationMs / 1000;

        metrics.externalCallDurationSeconds.observe(
            { target: options.target, operation: options.operation, status: 'success' },
            durationSeconds
        );
        logger.info(
            { ...options, durationMs, status: 'success' },
            'external call'
        );
        return result;
    } catch (error) {
        const durationMs = performance.now() - start;
        const durationSeconds = durationMs / 1000;

        metrics.externalCallDurationSeconds.observe(
            { target: options.target, operation: options.operation, status: 'error' },
            durationSeconds
        );
        logger.error(
            {
                ...options,
                durationMs,
                status: 'error',
                err: error instanceof Error ? error.message : String(error),
            },
            'external call failed'
        );
        throw error;
    }
}
