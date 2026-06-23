import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { AlertStatus, AlertType } from '../../src/domain/Alert';
import { PostgresAlertRepository } from '../../src/infrastructure/PostgresAlertRepository';

const databaseUrl = process.env.TELEMETRY_DATABASE_URL;

function sampleAlert(suffix: number, overrides: Partial<Parameters<typeof buildAlert>[0]> = {}) {
    return buildAlert({
        id: `integration-alert-${suffix}`,
        transferId: `integration-transfer-${suffix}`,
        ...overrides,
    });
}

function buildAlert(params: {
    id: string;
    transferId: string;
    type?: AlertType;
    status?: AlertStatus;
    resolvedAt?: Date | null;
}) {
    return {
        id: params.id,
        transferId: params.transferId,
        type: params.type ?? AlertType.RedZoneEntry,
        status: params.status ?? AlertStatus.Active,
        description: 'Integration test alert',
        latitude: -34.905,
        longitude: -56.165,
        triggeredAt: new Date('2026-06-17T12:00:00.000Z'),
        resolvedAt: params.resolvedAt ?? null,
        createdAt: new Date('2026-06-17T12:00:00.000Z'),
    };
}

describe.skipIf(!databaseUrl)('PostgresAlertRepository', () => {
    let pool: pg.Pool;
    let repository: PostgresAlertRepository;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'telemetry');
        repository = new PostgresAlertRepository(pool);
    });

    afterAll(async () => {
        await pool.end();
    });

    it('persists and lists alerts by transfer and status', async () => {
        const suffix = Date.now();
        const alert = sampleAlert(suffix);

        await repository.save(alert);

        const active = await repository.list({
            transferId: alert.transferId,
            status: AlertStatus.Active,
        });
        expect(active).toEqual([alert]);
    });

    it('upserts alert status on save', async () => {
        const suffix = Date.now();
        const alert = sampleAlert(suffix);

        await repository.save(alert);
        await repository.save({
            ...alert,
            status: AlertStatus.Resolved,
            resolvedAt: new Date('2026-06-17T13:00:00.000Z'),
        });

        expect(await repository.list({ transferId: alert.transferId, status: AlertStatus.Active })).toEqual(
            []
        );
        expect(
            await repository.findActiveByTransferAndType(alert.transferId, AlertType.RedZoneEntry)
        ).toBeNull();

        const resolved = await repository.list({
            transferId: alert.transferId,
            status: AlertStatus.Resolved,
        });
        expect(resolved[0]?.status).toBe(AlertStatus.Resolved);
    });

    it('finds active alert by transfer and type', async () => {
        const suffix = Date.now();
        const transferId = `integration-transfer-find-${suffix}`;
        const alert = buildAlert({
            id: `integration-alert-find-${suffix}`,
            transferId,
            type: AlertType.ProlongedStop,
        });

        await repository.save(alert);

        await expect(
            repository.findActiveByTransferAndType(transferId, AlertType.ProlongedStop)
        ).resolves.toEqual(alert);
        await expect(
            repository.findActiveByTransferAndType(transferId, AlertType.RedZoneEntry)
        ).resolves.toBeNull();
    });
});
