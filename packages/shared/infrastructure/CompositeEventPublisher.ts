import type { DomainEvent, EventPublisher } from '../application/EventBus';

/** Fan-out publisher: every adapter receives the same domain event. */
export class CompositeEventPublisher implements EventPublisher {
    constructor(private readonly publishers: EventPublisher[]) {}

    async publish<T>(event: DomainEvent<T>): Promise<void> {
        for (const publisher of this.publishers) {
            await publisher.publish(event);
        }
    }
}
