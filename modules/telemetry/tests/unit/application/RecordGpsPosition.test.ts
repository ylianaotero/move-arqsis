import { describe, expect, it } from 'vitest';

import { RecordGpsPosition } from '../../../src/application/RecordGpsPosition';
import { DetectGpsSituations } from '../../../src/application/DetectGpsSituations';
import { TelemetryRejectedError, TelemetryValidationError } from '../../../src/domain/errors';
import { InMemoryAlertRepository } from '../../../src/infrastructure/InMemoryAlertRepository';
import { InMemoryGpsPositionRepository } from '../../../src/infrastructure/InMemoryGpsPositionRepository';
import { createFakeClock } from '../../doubles/fakeClock';
import { createFakeIdGenerator } from '../../doubles/fakeIdGenerator';
import { StubActiveTransferLookup, StubGpsDeviceRegistry } from '../../doubles/stubs';

const NOW = new Date('2026-06-17T12:00:00.000Z');

function buildRecordGpsPosition() {
    const gpsPositionRepository = new InMemoryGpsPositionRepository();
    const alertRepository = new InMemoryAlertRepository();
    const clock = createFakeClock(NOW);
    const idGenerator = createFakeIdGenerator(['pos-1', 'alert-1']);

    const gpsSituationDetector = new DetectGpsSituations({
        clock,
        idGenerator: createFakeIdGenerator(['alert-1']),
        zoneCatalog: { listZones: async () => [] },
        gpsPositionRepository,
        alertRepository,
        prolongedStopMinutes: 5,
        prolongedStopRadiusMeters: 50,
    });

    return {
        gpsPositionRepository,
        useCase: new RecordGpsPosition({
            clock,
            idGenerator,
            gpsPositionRepository,
            gpsDeviceRegistry: new StubGpsDeviceRegistry(['gps-001']),
            activeTransferLookup: new StubActiveTransferLookup(),
            gpsSituationDetector,
        }),
    };
}

describe('RecordGpsPosition (F14)', () => {
    it('persists a position for a registered device without an active transfer', async () => {
        const { useCase, gpsPositionRepository } = buildRecordGpsPosition();

        const position = await useCase.execute({
            deviceId: 'gps-001',
            latitude: -34.9,
            longitude: -56.16,
            recordedAt: new Date('2026-06-17T11:59:00.000Z'),
        });

        expect(position).toMatchObject({
            id: 'pos-1',
            deviceId: 'gps-001',
            transferId: null,
            latitude: -34.9,
            longitude: -56.16,
            receivedAt: NOW,
        });

        const stored = await gpsPositionRepository.listRecentByTransfer(
            'transfer-1',
            new Date('2026-01-01T00:00:00.000Z')
        );
        expect(stored).toHaveLength(0);
    });

    it('rejects unknown GPS devices', async () => {
        const { useCase } = buildRecordGpsPosition();

        await expect(
            useCase.execute({
                deviceId: 'unknown',
                latitude: -34.9,
                longitude: -56.16,
                recordedAt: NOW,
            })
        ).rejects.toBeInstanceOf(TelemetryRejectedError);
    });

    it('validates required fields', async () => {
        const { useCase } = buildRecordGpsPosition();

        await expect(
            useCase.execute({
                deviceId: '  ',
                latitude: Number.NaN,
                longitude: Number.NaN,
                recordedAt: new Date('invalid'),
            })
        ).rejects.toBeInstanceOf(TelemetryValidationError);
    });
});
