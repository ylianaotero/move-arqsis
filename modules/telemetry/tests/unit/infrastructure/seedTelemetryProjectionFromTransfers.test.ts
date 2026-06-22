import { afterEach, describe, expect, it, vi } from 'vitest';

import { InMemoryTelemetryProjection } from '../../../src/infrastructure/InMemoryTelemetryProjection';
import { seedTelemetryProjectionFromTransfers } from '../../../src/infrastructure/seedTelemetryProjectionFromTransfers';

describe('seedTelemetryProjectionFromTransfers', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('seeds devices, zones and in-progress transfers from transfers HTTP', async () => {
        const projection = new InMemoryTelemetryProjection();

        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: string) => {
                if (url.endsWith('/transfers/vehicles')) {
                    return jsonResponse([
                        { id: 'vehicle-1', gpsDeviceId: 'gps-001' },
                        { id: 'vehicle-2', gpsDeviceId: 'gps-002' },
                    ]);
                }
                if (url.endsWith('/transfers/zones')) {
                    return jsonResponse([
                        {
                            id: 'zone-1',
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
                        },
                    ]);
                }
                if (url.endsWith('/transfers')) {
                    return jsonResponse({
                        transfers: [
                            {
                                id: 'transfer-1',
                                status: 'in_progress',
                                vehicleId: 'vehicle-1',
                                generatesAlerts: true,
                                goods: [{ categoryId: '56' }],
                            },
                            {
                                id: 'transfer-2',
                                status: 'completed',
                                vehicleId: 'vehicle-2',
                                generatesAlerts: false,
                            },
                        ],
                    });
                }
                throw new Error(`Unexpected fetch: ${url}`);
            })
        );

        await seedTelemetryProjectionFromTransfers(projection, 'http://transfers:3100');

        expect(await projection.isDeviceRegistered('gps-001')).toBe(true);
        expect(await projection.isDeviceRegistered('gps-002')).toBe(true);
        expect(await projection.listZones()).toHaveLength(1);
        expect(await projection.findActiveTransferByDeviceId('gps-001')).toEqual({
            id: 'transfer-1',
            vehicleId: 'vehicle-1',
            categoryIds: ['56'],
            generatesAlerts: true,
        });
        expect(await projection.findActiveTransferByDeviceId('gps-002')).toBeNull();
    });
});

function jsonResponse(body: unknown): Response {
    return {
        ok: true,
        status: 200,
        json: async () => body,
    } as Response;
}
