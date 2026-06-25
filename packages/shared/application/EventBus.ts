/**
 * Generic envelope for a domain event published to the {@link EventBus}.
 *
 * `topic` identifies the kind of event (e.g. `bookings.created`); `payload` carries the
 * event-specific data. Event payload contracts live in `@move/shared/domain`.
 */
export interface DomainEvent<T = unknown> {
    topic: string;
    payload: T;
    occurredAt: Date;
}

/** Port for components that only publish events (e.g. the bookings use cases). */
export interface EventPublisher {
    publish<T>(event: DomainEvent<T>): Promise<void>;
}

/** Port for components that consume events: a single topic, or every topic (observability). */
export interface EventSubscriber {
    subscribe<T>(topic: string, handler: (event: DomainEvent<T>) => Promise<void>): void;
    subscribeAll(handler: (event: DomainEvent) => Promise<void>): void;
}

/**
 * Publish-Subscribe bus. Split into {@link EventPublisher} and {@link EventSubscriber} so each
 * component depends only on what it needs (ISP). The in-memory adapter can be swapped for a real
 * broker (RabbitMQ, Redis, ...) without touching the modules that depend on these ports.
 */
export interface EventBus extends EventPublisher, EventSubscriber {}
