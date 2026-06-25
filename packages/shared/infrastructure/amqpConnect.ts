import type { ChannelModel } from 'amqplib';
import amqp from 'amqplib';

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolvePositiveInt(raw: string | undefined, fallback: number): number {
    if (!raw) {
        return fallback;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export interface AmqpConnectRetryOptions {
    attempts?: number;
    delayMs?: number;
}

/**
 * Connects to RabbitMQ with backoff. Used at container startup when `depends_on`
 * health may pass before the AMQP listener accepts connections.
 */
export async function connectAmqpWithRetry(
    url: string,
    options: AmqpConnectRetryOptions = {}
): Promise<ChannelModel> {
    const attempts =
        options.attempts ??
        resolvePositiveInt(process.env.RABBITMQ_CONNECT_RETRIES, 30);
    const delayMs =
        options.delayMs ??
        resolvePositiveInt(process.env.RABBITMQ_CONNECT_DELAY_MS, 2000);

    let lastError: unknown;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
        try {
            return await amqp.connect(url);
        } catch (error) {
            lastError = error;
            if (attempt < attempts) {
                console.warn(
                    `[rabbitmq] connect attempt ${attempt}/${attempts} failed, retrying in ${delayMs}ms...`
                );
                await sleep(delayMs);
            }
        }
    }

    throw lastError;
}
