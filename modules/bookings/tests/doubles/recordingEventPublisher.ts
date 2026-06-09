import type { DomainEvent, EventPublisher } from '@move/shared/application';

export interface RecordingEventPublisher extends EventPublisher {
    readonly events: DomainEvent[];
}

export function createRecordingEventPublisher(): RecordingEventPublisher {
    const events: DomainEvent[] = [];
    return {
        events,
        async publish(event) {
            events.push(event);
        },
    };
}
