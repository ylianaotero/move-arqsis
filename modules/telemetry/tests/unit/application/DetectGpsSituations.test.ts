import { describe, expect, it } from 'vitest';

import { TELEMETRY_ALERT_RESOLVED, TELEMETRY_ALERT_TRIGGERED } from '@move/shared/domain';

import { DetectGpsSituations } from '../../../src/application/DetectGpsSituations';
import { AlertStatus, AlertType } from '../../../src/domain/Alert';
import type { GpsPosition } from '../../../src/domain/GpsPosition';
import { InMemoryAlertRepository } from '../../../src/infrastructure/InMemoryAlertRepository';
import { InMemoryGpsPositionRepository } from '../../../src/infrastructure/InMemoryGpsPositionRepository';
import { createFakeClock } from '../../doubles/fakeClock';
import { createFakeIdGenerator } from '../../doubles/fakeIdGenerator';
import { redZonePolygon, StubZoneCatalog } from '../../doubles/stubs';

const NOW = new Date('2026-06-17T12:00:00.000Z');
const TRANSFER_ID = 'transfer-1';

function basePosition(overrides: Partial<GpsPosition> = {}): GpsPosition {
    return {
        id: 'pos-current',
        deviceId: 'gps-001',
        transferId: TRANSFER_ID,
        latitude: -34.905,
        longitude: -56.165,
        recordedAt: NOW,
        receivedAt: NOW,
        ...overrides,
    };
}

function buildDetectGpsSituations(options: {
    zones?: ReturnType<StubZoneCatalog['listZones']> extends Promise<infer T> ? T : never;
    positions?: GpsPosition[];
    seedAlerts?: Parameters<typeof InMemoryAlertRepository>[0];
    generatesAlerts?: boolean;
    prolongedStopMinutes?: number;
    eventPublisher?: { publish: (event: unknown) => Promise<void> };
}) {
    const gpsPositionRepository = new InMemoryGpsPositionRepository();
    for (const position of options.positions ?? []) {
        void gpsPositionRepository.save(position);
    }

    const alertRepository = new InMemoryAlertRepository(options.seedAlerts ?? []);
    const published: unknown[] = [];

    const useCase = new DetectGpsSituations({
        clock: createFakeClock(NOW),
        idGenerator: createFakeIdGenerator(['alert-1', 'alert-2', 'alert-3']),
        zoneCatalog: new StubZoneCatalog(options.zones ?? []),
        gpsPositionRepository,
        alertRepository,
        eventPublisher: options.eventPublisher ?? {
            publish: async (event) => {
                published.push(event);
            },
        },
        prolongedStopMinutes: options.prolongedStopMinutes ?? 5,
        prolongedStopRadiusMeters: 50,
    });

    return { useCase, alertRepository, gpsPositionRepository, published };
}

const activeTransfer = {
    id: TRANSFER_ID,
    vehicleId: 'vehicle-1',
    categoryIds: ['cat-alerts'],
    generatesAlerts: true,
};

const silentTransfer = {
    ...activeTransfer,
    generatesAlerts: false,
};

describe('DetectGpsSituations (F15/F16)', () => {
    it('creates a red-zone alert when the vehicle enters a red polygon', async () => {
        const { useCase, alertRepository } = buildDetectGpsSituations({
            zones: [
                {
                    id: 'zone-red',
                    name: 'Puerto',
                    type: 'red',
                    polygon: redZonePolygon(-56.2, -34.91, -56.15, -34.9),
                },
            ],
        });

        await useCase.execute({
            position: basePosition(),
            transfer: activeTransfer,
        });

        const alerts = await alertRepository.list({ transferId: TRANSFER_ID });
        expect(alerts).toHaveLength(1);
        expect(alerts[0]).toMatchObject({
            id: 'alert-1',
            type: AlertType.RedZoneEntry,
            status: AlertStatus.Active,
        });
    });

    it('skips alert generation when transfer.generatesAlerts is false', async () => {
        const { useCase, alertRepository } = buildDetectGpsSituations({
            zones: [
                {
                    id: 'zone-red',
                    name: 'Puerto',
                    type: 'red',
                    polygon: redZonePolygon(-56.2, -34.91, -56.15, -34.9),
                },
            ],
        });

        await useCase.execute({
            position: basePosition(),
            transfer: silentTransfer,
        });

        expect(await alertRepository.list({ transferId: TRANSFER_ID })).toHaveLength(0);
    });

    it('creates a prolonged-stop alert when positions stay within radius', async () => {
        const start = new Date('2026-06-17T11:55:00.000Z');
        const { useCase, alertRepository } = buildDetectGpsSituations({
            positions: [
                basePosition({
                    id: 'pos-1',
                    latitude: -34.905,
                    longitude: -56.165,
                    recordedAt: start,
                }),
                basePosition({
                    id: 'pos-2',
                    latitude: -34.90501,
                    longitude: -56.16501,
                    recordedAt: new Date('2026-06-17T11:57:00.000Z'),
                }),
            ],
        });

        await useCase.execute({
            position: basePosition({
                id: 'pos-3',
                latitude: -34.90502,
                longitude: -56.16502,
                recordedAt: NOW,
            }),
            transfer: activeTransfer,
        });

        const alerts = await alertRepository.list({ transferId: TRANSFER_ID });
        expect(alerts).toHaveLength(1);
        expect(alerts[0]).toMatchObject({
            type: AlertType.ProlongedStop,
            status: AlertStatus.Active,
        });
    });

    it('auto-resolves red-zone alert when the vehicle leaves the polygon', async () => {
        const redZone = {
            id: 'zone-red',
            name: 'Puerto',
            type: 'red' as const,
            polygon: redZonePolygon(-56.2, -34.91, -56.15, -34.9),
        };
        const { useCase, alertRepository, published } = buildDetectGpsSituations({
            zones: [redZone],
        });

        await useCase.execute({
            position: basePosition(),
            transfer: activeTransfer,
        });
        expect((await alertRepository.list({ status: AlertStatus.Active })).length).toBe(1);

        await useCase.execute({
            position: basePosition({
                id: 'pos-outside',
                latitude: -34.88,
                longitude: -56.1,
                recordedAt: new Date('2026-06-17T12:01:00.000Z'),
            }),
            transfer: activeTransfer,
        });

        const resolved = await alertRepository.list({
            transferId: TRANSFER_ID,
            status: AlertStatus.Resolved,
        });
        expect(resolved).toHaveLength(1);
        expect(resolved[0]?.resolvedAt).toEqual(new Date('2026-06-17T12:01:00.000Z'));
        expect(await alertRepository.list({ status: AlertStatus.Active })).toHaveLength(0);
        expect(published).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ topic: TELEMETRY_ALERT_TRIGGERED }),
                expect.objectContaining({ topic: TELEMETRY_ALERT_RESOLVED }),
            ])
        );
    });

    it('auto-resolves prolonged-stop alert when the vehicle moves again', async () => {
        const start = new Date('2026-06-17T11:55:00.000Z');
        const { useCase, alertRepository, gpsPositionRepository, published } =
            buildDetectGpsSituations({
                positions: [
                    basePosition({
                        id: 'pos-1',
                        latitude: -34.905,
                        longitude: -56.165,
                        recordedAt: start,
                    }),
                    basePosition({
                        id: 'pos-2',
                        latitude: -34.90501,
                        longitude: -56.16501,
                        recordedAt: new Date('2026-06-17T11:57:00.000Z'),
                    }),
                ],
            });

        await useCase.execute({
            position: basePosition({
                id: 'pos-3',
                latitude: -34.90502,
                longitude: -56.16502,
                recordedAt: NOW,
            }),
            transfer: activeTransfer,
        });
        expect((await alertRepository.list({ status: AlertStatus.Active })).length).toBe(1);

        const movingPosition = basePosition({
            id: 'pos-4',
            latitude: -34.91,
            longitude: -56.17,
            recordedAt: new Date('2026-06-17T12:01:00.000Z'),
        });
        await gpsPositionRepository.save(movingPosition);

        await useCase.execute({
            position: movingPosition,
            transfer: activeTransfer,
        });

        const resolved = await alertRepository.list({
            transferId: TRANSFER_ID,
            status: AlertStatus.Resolved,
        });
        expect(resolved).toHaveLength(1);
        expect(resolved[0]?.type).toBe(AlertType.ProlongedStop);
        expect(resolved[0]?.resolvedAt).toEqual(new Date('2026-06-17T12:01:00.000Z'));
        expect(published).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ topic: TELEMETRY_ALERT_RESOLVED }),
            ])
        );
    });
});
