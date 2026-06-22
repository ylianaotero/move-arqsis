import { describe, expect, it } from 'vitest';

import {
    TRANSFER_COMPLETED,
    TRANSFER_STARTED,
    TRANSFER_VEHICLE_UPSERTED,
    TRANSFER_ZONE_DELETED,
    TRANSFER_ZONE_UPSERTED,
} from '@move/shared/domain';

import { TelemetryReadModel } from '../../../src/infrastructure/TelemetryReadModel';
import { registerTelemetryProjectionHandlers } from '../../../src/infrastructure/TelemetryProjectionUpdater';

function createSubscriber() {
    const handlers = new Map<string, Array<(event: unknown) => Promise<void>>>();
    return {
        subscribe<T>(topic: string, handler: (event: { payload: T }) => Promise<void>) {
            const list = handlers.get(topic) ?? [];
            list.push(handler as (event: unknown) => Promise<void>);
            handlers.set(topic, list);
        },
        async publish(topic: string, payload: unknown) {
            for (const handler of handlers.get(topic) ?? []) {
                await handler({ payload });
            }
        },
    };
}

describe('TelemetryProjectionUpdater', () => {
    it('keeps active transfers and zones in the read model', async () => {
        const readModel = new TelemetryReadModel();
        const subscriber = createSubscriber();
        registerTelemetryProjectionHandlers(subscriber, readModel);

        await subscriber.publish(TRANSFER_VEHICLE_UPSERTED, {
            vehicleId: 'vehicle-1',
            gpsDeviceId: 'gps-001',
        });
        await subscriber.publish(TRANSFER_ZONE_UPSERTED, {
            zoneId: 'zone-1',
            name: 'Puerto',
            type: 'red',
            polygon: {
                type: 'Polygon',
                coordinates: [
                    [
                        [-56.2, -34.91],
                        [-56.15, -34.91],
                        [-56.15, -34.9],
                        [-56.2, -34.9],
                        [-56.2, -34.91],
                    ],
                ],
            },
        });
        await subscriber.publish(TRANSFER_STARTED, {
            transferId: 'transfer-1',
            vehicleId: 'vehicle-1',
            driverId: 'driver-1',
            gpsDeviceId: 'gps-001',
            categoryIds: ['56'],
            generatesAlerts: true,
            startedAt: '2026-06-17T12:00:00.000Z',
        });

        expect(readModel.isDeviceRegistered('gps-001')).toBe(true);
        expect(readModel.findActiveTransferByDeviceId('gps-001')).toEqual({
            id: 'transfer-1',
            vehicleId: 'vehicle-1',
            categoryIds: ['56'],
            generatesAlerts: true,
        });
        expect(readModel.listZones()).toHaveLength(1);

        await subscriber.publish(TRANSFER_COMPLETED, {
            transferId: 'transfer-1',
            vehicleId: 'vehicle-1',
            gpsDeviceId: 'gps-001',
            completedAt: '2026-06-17T13:00:00.000Z',
        });
        expect(readModel.findActiveTransferByDeviceId('gps-001')).toBeNull();

        await subscriber.publish(TRANSFER_ZONE_DELETED, { zoneId: 'zone-1' });
        expect(readModel.listZones()).toHaveLength(0);
    });
});
