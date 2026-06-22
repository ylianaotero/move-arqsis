import type { Clock, IdGenerator } from '@move/shared/application';

import { TelemetryRejectedError, TelemetryValidationError } from '../domain/errors';
import type { GpsPosition } from '../domain/GpsPosition';
import type { ActiveTransferLookup } from './ports/ActiveTransferLookup';
import type { GpsDeviceRegistry } from './ports/GpsDeviceRegistry';
import type { GpsPositionRepository } from './ports/GpsPositionRepository';
import type { GpsSituationDetector } from './ports/GpsSituationDetector';

export interface RecordGpsPositionDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    gpsPositionRepository: GpsPositionRepository;
    gpsDeviceRegistry: GpsDeviceRegistry;
    activeTransferLookup: ActiveTransferLookup;
    gpsSituationDetector: GpsSituationDetector;
}

export interface RecordGpsPositionInput {
    deviceId: string;
    latitude: number;
    longitude: number;
    recordedAt: Date;
}

/** Ingest and verify GPS from registered devices. */
export class RecordGpsPosition {
    constructor(private readonly deps: RecordGpsPositionDeps) {}

    async execute(input: RecordGpsPositionInput): Promise<GpsPosition> {
        this.validateInput(input);

        const deviceId = input.deviceId.trim();
        const isRegistered = await this.deps.gpsDeviceRegistry.isRegistered(deviceId);
        if (!isRegistered) {
            throw new TelemetryRejectedError('GPS device is not registered to any vehicle.');
        }

        const activeTransfer =
            await this.deps.activeTransferLookup.findInProgressByDeviceId(deviceId);

        const receivedAt = this.deps.clock.now();
        const position: GpsPosition = {
            id: this.deps.idGenerator.next(),
            deviceId,
            transferId: activeTransfer?.id ?? null,
            latitude: input.latitude,
            longitude: input.longitude,
            recordedAt: input.recordedAt,
            receivedAt,
        };

        await this.deps.gpsPositionRepository.save(position);

        if (activeTransfer) {
            await this.deps.gpsSituationDetector.execute({
                position,
                transfer: activeTransfer,
            });
        }

        return position;
    }

    private validateInput(input: RecordGpsPositionInput): void {
        const errors: string[] = [];

        if (!input.deviceId?.trim()) {
            errors.push('deviceId is required.');
        }
        if (typeof input.latitude !== 'number' || !Number.isFinite(input.latitude)) {
            errors.push('latitude must be a finite number.');
        }
        if (typeof input.longitude !== 'number' || !Number.isFinite(input.longitude)) {
            errors.push('longitude must be a finite number.');
        }
        if (!(input.recordedAt instanceof Date) || Number.isNaN(input.recordedAt.getTime())) {
            errors.push('recordedAt must be a valid date.');
        }

        if (errors.length > 0) {
            throw new TelemetryValidationError(errors);
        }
    }
}
