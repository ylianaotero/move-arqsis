import type { DomainEvent, EventPublisher } from '../../application/EventBus';
import type { Logger } from '../../application/Logger';
import type { MoveMetricsRegistry } from './createMetricsRegistry';
import { observeDomainEvent } from './domainEventObservation';
import { logExternalCall } from './logExternalCall';

/** Decorates an event publisher with domain-event and RabbitMQ observability (R4). */
export class ObservedEventPublisher implements EventPublisher {
    constructor(
        private readonly inner: EventPublisher,
        private readonly logger: Logger,
        private readonly metrics: MoveMetricsRegistry,
        private readonly externalTarget = 'rabbitmq'
    ) {}

    async publish<T>(event: DomainEvent<T>): Promise<void> {
        observeDomainEvent(event, this.logger, this.metrics);
        await logExternalCall(
            this.logger,
            this.metrics,
            { target: this.externalTarget, operation: `publish:${event.topic}` },
            () => this.inner.publish(event)
        );
    }

    async close(): Promise<void> {
        if ('close' in this.inner && typeof this.inner.close === 'function') {
            await this.inner.close();
        }
    }
}
