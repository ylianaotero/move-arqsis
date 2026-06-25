import type { Channel, ChannelModel, ConsumeMessage } from 'amqplib';

import type { DomainEvent, EventSubscriber } from '../application/EventBus';

import { connectAmqpWithRetry } from './amqpConnect';
import { deserializeDomainEvent } from './RabbitMqEventPublisher';
import { MOVE_EVENTS_EXCHANGE } from './rabbitMqConfig';

type AnyHandler = (event: DomainEvent) => Promise<void>;

/**
 * Consumes domain events from a durable queue bound to subscribed topics on a topic exchange.
 * Call {@link start} after registering handlers with {@link subscribe}.
 */
export class RabbitMqEventSubscriber implements EventSubscriber {
    private readonly handlersByTopic = new Map<string, AnyHandler[]>();
    private readonly catchAllHandlers: AnyHandler[] = [];
    private connection: ChannelModel | null = null;
    private channel: Channel | null = null;

    constructor(
        private readonly url: string,
        private readonly queueName: string,
        private readonly exchange = MOVE_EVENTS_EXCHANGE,
        private readonly onHandlerError: (topic: string, error: unknown) => void = (
            topic,
            error
        ) => {
            console.error(`[rabbitmq] handler failed for ${topic}`, error);
        }
    ) {}

    subscribe<T>(topic: string, handler: (event: DomainEvent<T>) => Promise<void>): void {
        const handlers = this.handlersByTopic.get(topic) ?? [];
        handlers.push(handler as AnyHandler);
        this.handlersByTopic.set(topic, handlers);
    }

    subscribeAll(handler: (event: DomainEvent) => Promise<void>): void {
        this.catchAllHandlers.push(handler);
    }

    async start(): Promise<void> {
        if (this.channel) {
            return;
        }

        this.connection = await connectAmqpWithRetry(this.url);
        this.connection.on('error', (error) => {
            console.error('[rabbitmq] subscriber connection error', error);
        });
        this.connection.on('close', () => {
            this.channel = null;
            this.connection = null;
        });

        this.channel = await this.connection.createChannel();
        await this.channel.assertExchange(this.exchange, 'topic', { durable: true });
        await this.channel.assertQueue(this.queueName, { durable: true });

        for (const topic of this.handlersByTopic.keys()) {
            await this.channel.bindQueue(this.queueName, this.exchange, topic);
        }

        await this.channel.prefetch(1);
        await this.channel.consume(this.queueName, (message) => {
            void this.handleMessage(message);
        });

        console.log(`[rabbitmq] consuming queue ${this.queueName} on ${this.exchange}`);
    }

    async close(): Promise<void> {
        await this.channel?.close();
        await this.connection?.close();
        this.channel = null;
        this.connection = null;
    }

    private async handleMessage(message: ConsumeMessage | null): Promise<void> {
        if (!message || !this.channel) {
            return;
        }

        try {
            const event = deserializeDomainEvent(message.content.toString());
            const handlers = [
                ...(this.handlersByTopic.get(event.topic) ?? []),
                ...this.catchAllHandlers,
            ];

            for (const handler of handlers) {
                try {
                    await handler(event);
                } catch (error) {
                    this.onHandlerError(event.topic, error);
                }
            }

            this.channel.ack(message);
        } catch (error) {
            console.error('[rabbitmq] failed to process message', error);
            this.channel.nack(message, false, false);
        }
    }
}
