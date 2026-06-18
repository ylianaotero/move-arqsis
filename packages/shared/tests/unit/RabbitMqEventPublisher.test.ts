import { describe, expect, it } from 'vitest';

import { deserializeDomainEvent } from '../../infrastructure/RabbitMqEventPublisher';

describe('deserializeDomainEvent', () => {
    it('restores topic, payload and occurredAt from JSON', () => {
        const event = deserializeDomainEvent(
            JSON.stringify({
                topic: 'bookings.created',
                payload: { bookingId: 'b-1', customerId: 'c-1', companyId: null, categoryIds: ['56'] },
                occurredAt: '2026-06-01T12:00:00.000Z',
            })
        );

        expect(event).toEqual({
            topic: 'bookings.created',
            payload: { bookingId: 'b-1', customerId: 'c-1', companyId: null, categoryIds: ['56'] },
            occurredAt: new Date('2026-06-01T12:00:00.000Z'),
        });
    });
});
