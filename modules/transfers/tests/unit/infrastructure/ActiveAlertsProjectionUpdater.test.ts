import { describe, expect, it } from 'vitest';

import {
    TELEMETRY_ALERT_RESOLVED,
    TELEMETRY_ALERT_TRIGGERED,
    TRANSFER_COMPLETED,
} from '@move/shared/domain';

import { InMemoryActiveAlertsProjection } from '../../../src/infrastructure/InMemoryActiveAlertsProjection';
import { registerActiveAlertsProjectionHandlers } from '../../../src/infrastructure/ActiveAlertsProjectionUpdater';

describe('ActiveAlertsProjectionUpdater', () => {
    it('updates projection from telemetry and transfer events', async () => {
        const projection = new InMemoryActiveAlertsProjection();
        const subscriber = createSubscriber();
        registerActiveAlertsProjectionHandlers(subscriber, projection);

        await subscriber.publish(TELEMETRY_ALERT_TRIGGERED, {
            alertId: 'alert-1',
            transferId: 'transfer-1',
            type: 'red_zone_entry',
            description: 'Red zone',
            triggeredAt: '2026-06-01T12:10:00.000Z',
        });

        expect(await projection.listActive()).toEqual([
            {
                id: 'alert-1',
                transferId: 'transfer-1',
                type: 'red_zone_entry',
                description: 'Red zone',
                triggeredAt: new Date('2026-06-01T12:10:00.000Z'),
            },
        ]);

        await subscriber.publish(TELEMETRY_ALERT_RESOLVED, {
            alertId: 'alert-1',
            transferId: 'transfer-1',
            resolvedAt: '2026-06-01T13:00:00.000Z',
        });

        expect(await projection.listActive()).toEqual([]);

        await subscriber.publish(TELEMETRY_ALERT_TRIGGERED, {
            alertId: 'alert-2',
            transferId: 'transfer-2',
            type: 'prolonged_stop',
            description: 'Stop',
            triggeredAt: '2026-06-01T12:20:00.000Z',
        });
        await subscriber.publish(TRANSFER_COMPLETED, {
            transferId: 'transfer-2',
            vehicleId: 'van-1',
            gpsDeviceId: 'gps-1',
            completedAt: '2026-06-01T14:00:00.000Z',
        });

        expect(await projection.listActive()).toEqual([]);
    });
});

function createSubscriber() {
    const handlers = new Map<string, Array<(event: { payload: unknown }) => Promise<void>>>();

    return {
        subscribe<T>(topic: string, handler: (event: { payload: T }) => Promise<void>) {
            const list = handlers.get(topic) ?? [];
            list.push(handler as (event: { payload: unknown }) => Promise<void>);
            handlers.set(topic, list);
        },
        async publish(topic: string, payload: unknown) {
            for (const handler of handlers.get(topic) ?? []) {
                await handler({ payload });
            }
        },
    };
}
