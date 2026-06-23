import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import type { GpsPosition } from '../../src/domain/GpsPosition';
import { PostgresGpsPositionRepository } from '../../src/infrastructure/PostgresGpsPositionRepository';

const databaseUrl = process.env.TELEMETRY_DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgresGpsPositionRepository', () => {
    let pool: pg.Pool;
    let repository: PostgresGpsPositionRepository;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'telemetry');
        repository = new PostgresGpsPositionRepository(pool);
    });

    afterAll(async () => {
        await pool.end();
    });

    it('persists and lists recent positions by transfer', async () => {
        const suffix = Date.now();
        const transferId = `integration-transfer-gps-${suffix}`;

        const older: GpsPosition = {
            id: `integration-gps-old-${suffix}`,
            deviceId: 'gps-integration',
            transferId,
            latitude: -34.905,
            longitude: -56.165,
            recordedAt: new Date('2026-06-17T11:55:00.000Z'),
            receivedAt: new Date('2026-06-17T11:55:01.000Z'),
        };
        const newer: GpsPosition = {
            id: `integration-gps-new-${suffix}`,
            deviceId: 'gps-integration',
            transferId,
            latitude: -34.906,
            longitude: -56.166,
            recordedAt: new Date('2026-06-17T12:00:00.000Z'),
            receivedAt: new Date('2026-06-17T12:00:01.000Z'),
        };

        await repository.save(older);
        await repository.save(newer);

        const recent = await repository.listRecentByTransfer(
            transferId,
            new Date('2026-06-17T11:56:00.000Z')
        );

        expect(recent.map((position) => position.id)).toEqual([newer.id]);
    });
});
