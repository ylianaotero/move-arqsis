import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { PostgresTelemetryProjection } from '../../src/infrastructure/PostgresTelemetryProjection';

const databaseUrl = process.env.TELEMETRY_DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgresTelemetryProjection', () => {
    let pool: pg.Pool;
    let projection: PostgresTelemetryProjection;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'telemetry');
        projection = new PostgresTelemetryProjection(pool);
    });

    afterAll(async () => {
        await pool.end();
    });

    it('registers devices and tracks active transfers', async () => {
        const suffix = Date.now();
        const deviceId = `gps-proj-${suffix}`;

        await projection.registerDevice(deviceId);
        expect(await projection.isDeviceRegistered(deviceId)).toBe(true);

        await projection.setActiveTransfer(deviceId, {
            id: `transfer-proj-${suffix}`,
            vehicleId: 'van-proj',
            categoryIds: ['56'],
            generatesAlerts: true,
        });

        expect(await projection.findActiveTransferByDeviceId(deviceId)).toEqual({
            id: `transfer-proj-${suffix}`,
            vehicleId: 'van-proj',
            categoryIds: ['56'],
            generatesAlerts: true,
        });

        await projection.clearActiveTransfer(deviceId);
        expect(await projection.findActiveTransferByDeviceId(deviceId)).toBeNull();
    });

    it('upserts and deletes projected zones', async () => {
        const suffix = Date.now();
        const zoneId = `zone-proj-${suffix}`;

        await projection.upsertZone({
            id: zoneId,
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

        expect(await projection.hasZones()).toBe(true);
        expect(await projection.listZones()).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: zoneId,
                    type: 'red',
                }),
            ])
        );

        await projection.deleteZone(zoneId);
        expect((await projection.listZones()).some((zone) => zone.id === zoneId)).toBe(false);
    });
});
