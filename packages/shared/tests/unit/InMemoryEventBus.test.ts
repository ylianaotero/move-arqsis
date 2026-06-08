import { describe, expect, it, vi } from 'vitest';

import type { DomainEvent } from '../../application/EventBus';
import { InMemoryEventBus } from '../../infrastructure/InMemoryEventBus';

function event(topic: string, payload: unknown = {}): DomainEvent {
    return { topic, payload, occurredAt: new Date() };
}

describe('InMemoryEventBus', () => {
    it('delivers an event to every handler subscribed to its topic (fan-out)', async () => {
        const bus = new InMemoryEventBus();
        const first = vi.fn().mockResolvedValue(undefined);
        const second = vi.fn().mockResolvedValue(undefined);
        bus.subscribe('bookings.created', first);
        bus.subscribe('bookings.created', second);

        await bus.publish(event('bookings.created', { id: '1' }));

        expect(first).toHaveBeenCalledOnce();
        expect(second).toHaveBeenCalledOnce();
    });

    it('does not deliver an event to handlers of other topics', async () => {
        const bus = new InMemoryEventBus();
        const other = vi.fn().mockResolvedValue(undefined);
        bus.subscribe('catalog.updated', other);

        await bus.publish(event('bookings.created'));

        expect(other).not.toHaveBeenCalled();
    });

    it('delivers every event to subscribeAll handlers (observability)', async () => {
        const bus = new InMemoryEventBus();
        const auditor = vi.fn().mockResolvedValue(undefined);
        bus.subscribeAll(auditor);

        await bus.publish(event('bookings.created'));
        await bus.publish(event('catalog.updated'));

        expect(auditor).toHaveBeenCalledTimes(2);
    });

    it('isolates a failing handler: the publisher and other handlers are not affected', async () => {
        const errors: unknown[] = [];
        const bus = new InMemoryEventBus((_topic, error) => errors.push(error));
        const failing = vi.fn().mockRejectedValue(new Error('boom'));
        const healthy = vi.fn().mockResolvedValue(undefined);
        bus.subscribe('bookings.created', failing);
        bus.subscribe('bookings.created', healthy);

        await expect(bus.publish(event('bookings.created'))).resolves.toBeUndefined();
        expect(healthy).toHaveBeenCalledOnce();
        expect(errors).toHaveLength(1);
    });
});
