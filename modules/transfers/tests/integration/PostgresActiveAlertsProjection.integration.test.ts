import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { PostgresActiveAlertsProjection } from '../../src/infrastructure/PostgresActiveAlertsProjection';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgresActiveAlertsProjection', () => {
    let pool: pg.Pool;
    let projection: PostgresActiveAlertsProjection;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'transfers');
        projection = new PostgresActiveAlertsProjection(pool);
    });

    afterAll(async () => {
        await pool.end();
    });

    it('upserts, lists and removes active alerts', async () => {
        const suffix = Date.now();
        const alertId = `integration-alert-${suffix}`;
        const transferId = `integration-transfer-${suffix}`;

        await projection.upsertActiveAlert({
            id: alertId,
            transferId,
            type: 'red_zone_entry',
            description: 'Red zone',
            triggeredAt: new Date('2026-06-01T12:10:00.000Z'),
        });

        expect(await projection.listActive()).toEqual(
            expect.arrayContaining([
                {
                    id: alertId,
                    transferId,
                    type: 'red_zone_entry',
                    description: 'Red zone',
                    triggeredAt: new Date('2026-06-01T12:10:00.000Z'),
                },
            ])
        );

        await projection.removeActiveAlert(alertId);
        expect(
            (await projection.listActive()).filter((alert) => alert.id === alertId)
        ).toEqual([]);
    });

    it('clears all alerts for a transfer', async () => {
        const suffix = Date.now();
        const transferId = `integration-transfer-clear-${suffix}`;

        await projection.upsertActiveAlert({
            id: `integration-alert-a-${suffix}`,
            transferId,
            type: 'prolonged_stop',
            description: 'Stop',
            triggeredAt: new Date('2026-06-01T12:10:00.000Z'),
        });
        await projection.upsertActiveAlert({
            id: `integration-alert-b-${suffix}`,
            transferId,
            type: 'red_zone_entry',
            description: 'Zone',
            triggeredAt: new Date('2026-06-01T12:11:00.000Z'),
        });

        await projection.clearAlertsForTransfer(transferId);

        expect(
            (await projection.listActive()).filter((alert) => alert.transferId === transferId)
        ).toEqual([]);
    });
});
