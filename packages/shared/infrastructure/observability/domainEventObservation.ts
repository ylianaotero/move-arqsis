import type { DomainEvent } from '../../application/EventBus';
import type { Logger } from '../../application/Logger';
import {
    BOOKING_READY_FOR_TRANSFER,
    TELEMETRY_ALERT_TRIGGERED,
    type BookingReadyForTransferPayload,
    type TelemetryAlertTriggeredPayload,
} from '../../domain/events';
import type { MoveMetricsRegistry } from './createMetricsRegistry';

/** Records structured logs and Prometheus counters for a domain event (R4). */
export function observeDomainEvent(
    event: DomainEvent,
    logger: Logger,
    metrics: MoveMetricsRegistry
): void {
    logger.info(
        { topic: event.topic, occurredAt: event.occurredAt.toISOString() },
        'domain event'
    );
    metrics.domainEventsTotal.inc({ topic: event.topic });

    if (event.topic === BOOKING_READY_FOR_TRANSFER) {
        const payload = event.payload as BookingReadyForTransferPayload;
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
}
