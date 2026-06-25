import type { Channel, ChannelModel } from 'amqplib';

import type { DomainEvent, EventPublisher } from '../application/EventBus';

import { connectAmqpWithRetry } from './amqpConnect';
import { MOVE_EVENTS_EXCHANGE } from './rabbitMqConfig';

interface SerializedDomainEvent {
    topic: string;
    payload: unknown;
    occurredAt: string;
}

/**
 * Publishes {@link DomainEvent}s to a durable topic exchange. Routing key = `event.topic`.
 */
export class RabbitMqEventPublisher implements EventPublisher {
    private connection: ChannelModel | null = null;
    private channel: Channel | null = null;

    constructor(
        private readonly url: string,
        private readonly exchange = MOVE_EVENTS_EXCHANGE
    ) {}

    async publish<T>(event: DomainEvent<T>): Promise<void> {
        const channel = await this.getChannel();
        const body = Buffer.from(
            JSON.stringify({
                topic: event.topic,
                payload: event.payload,
                occurredAt: event.occurredAt.toISOString(),
            } satisfies SerializedDomainEvent)
        );

        channel.publish(this.exchange, event.topic, body, {
            persistent: true,
            contentType: 'application/json',
        });
    }

    async close(): Promise<void> {
        await this.channel?.close();
        await this.connection?.close();
        this.channel = null;
        this.connection = null;
    }

    private async getChannel(): Promise<Channel> {
        if (this.channel) {
            return this.channel;
        }

        this.connection = await connectAmqpWithRetry(this.url);
        this.connection.on('error', (error) => {
            console.error('[rabbitmq] publisher connection error', error);
        });
        this.connection.on('close', () => {
            this.channel = null;
            this.connection = null;
        });

        this.channel = await this.connection.createChannel();
        await this.channel.assertExchange(this.exchange, 'topic', { durable: true });
        return this.channel;
    }
}

export function deserializeDomainEvent(raw: string): DomainEvent {
    const parsed = JSON.parse(raw) as SerializedDomainEvent;
    return {
        topic: parsed.topic,
        payload: parsed.payload,
        occurredAt: new Date(parsed.occurredAt),
    };
}
