import type { EventSubscriber } from '../../application/EventBus';
import type { Logger } from '../../application/Logger';
import type { MoveMetricsRegistry } from './createMetricsRegistry';
import { observeDomainEvent } from './domainEventObservation';

/**
 * Subscribes to every domain event for structured logging and counters (R4).
 * Safe to register on in-process buses and RabbitMQ subscribers.
 */
export function registerDomainEventObserver(
    subscriber: Pick<EventSubscriber, 'subscribeAll'>,
    logger: Logger,
    metrics: MoveMetricsRegistry
): void {
    subscriber.subscribeAll(async (event) => {
        observeDomainEvent(event, logger, metrics);
    });
}
