import type { DomainEvent, EventBus } from '../application/EventBus';

type AnyHandler = (event: DomainEvent) => Promise<void>;

/**
 * In-memory Publish-Subscribe bus. Each `publish` runs the handlers subscribed to the event's
 * topic plus the catch-all handlers (`subscribeAll`, used by observability).
 *
 * Subscriber failures are isolated: a throwing handler is reported via `onHandlerError` but does
 * not break the publisher nor the other handlers (degraded operation, R7). A real broker would add
 * durability and retries; this adapter is enough for tests, demos and single-process runs.
 *
 * Note: handlers run synchronously within `publish` (awaited), so in a single process the read
 * models are updated before `publish` resolves. Eventual consistency only appears with a real
 * broker.
 */
export class InMemoryEventBus implements EventBus {
    private readonly handlersByTopic = new Map<string, AnyHandler[]>();
    private readonly catchAllHandlers: AnyHandler[] = [];

    constructor(private readonly onHandlerError: (topic: string, error: unknown) => void = () => {}) {}

    async publish<T>(event: DomainEvent<T>): Promise<void> {
        const handlers = [...(this.handlersByTopic.get(event.topic) ?? []), ...this.catchAllHandlers];
        for (const handler of handlers) {
            try {
                await handler(event as DomainEvent);
            } catch (error) {
                this.onHandlerError(event.topic, error);
            }
        }
    }

    subscribe<T>(topic: string, handler: (event: DomainEvent<T>) => Promise<void>): void {
        const handlers = this.handlersByTopic.get(topic) ?? [];
        handlers.push(handler as AnyHandler);
        this.handlersByTopic.set(topic, handlers);
    }

    subscribeAll(handler: (event: DomainEvent) => Promise<void>): void {
        this.catchAllHandlers.push(handler);
    }
}
