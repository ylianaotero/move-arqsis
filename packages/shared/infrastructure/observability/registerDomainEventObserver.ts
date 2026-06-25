import type { EventSubscriber } from '../../application/EventBus';
import type { Logger } from '../../application/Logger';
import {
    BOOKING_CREATED,
    TELEMETRY_ALERT_TRIGGERED,
    type BookingCreatedPayload,
    type TelemetryAlertTriggeredPayload,
} from '../../domain/events';
import type { MoveMetricsRegistry } from './createMetricsRegistry';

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
        logger.info(
            { topic: event.topic, occurredAt: event.occurredAt.toISOString() },
            'domain event'
        );
        metrics.domainEventsTotal.inc({ topic: event.topic });

        if (event.topic === BOOKING_CREATED) {
            const payload = event.payload as BookingCreatedPayload;
            const seen = new Set<string>();
            for (const category of payload.categories ?? []) {
                if (seen.has(category.categoryId)) {
                    continue;
                }
                seen.add(category.categoryId);
                metrics.bookingsByCategoryTotal.inc({ category_id: category.categoryId });
            }
        }

        if (event.topic === TELEMETRY_ALERT_TRIGGERED) {
            const payload = event.payload as TelemetryAlertTriggeredPayload;
            metrics.alertsTotal.inc({ type: payload.type });
        }
    });
}
