import { Router, type Request, type Response } from 'express';

import type { TelemetryModule } from '../bootstrap/telemetryModule';
import { TelemetryValidationError } from '../domain/errors';
import { asyncHandler } from './asyncHandler';

interface GpsRequestBody {
    deviceId?: unknown;
    latitude?: unknown;
    longitude?: unknown;
    recordedAt?: unknown;
}

/** F14: GPS ingest endpoint. */
export function createGpsRouter(module: TelemetryModule): Router {
    const router = Router();

    router.post(
        '/',
        asyncHandler(async (req: Request, res: Response) => {
            const body = (req.body ?? {}) as GpsRequestBody;
            const position = await module.recordGpsPosition.execute({
                deviceId: requireString(body.deviceId, 'deviceId'),
                latitude: requireNumber(body.latitude, 'latitude'),
                longitude: requireNumber(body.longitude, 'longitude'),
                recordedAt: requireDate(body.recordedAt, 'recordedAt'),
            });

            res.status(201).json({
                id: position.id,
                deviceId: position.deviceId,
                transferId: position.transferId,
                latitude: position.latitude,
                longitude: position.longitude,
                recordedAt: position.recordedAt.toISOString(),
                receivedAt: position.receivedAt.toISOString(),
            });
        })
    );

    return router;
}

function requireString(value: unknown, fieldName: string): string {
    if (typeof value !== 'string' || !value.trim()) {
        throw new TelemetryValidationError([`${fieldName} must be a non-empty string.`]);
    }
    return value;
}

function requireNumber(value: unknown, fieldName: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TelemetryValidationError([`${fieldName} must be a finite number.`]);
    }
    return value;
}

function requireDate(value: unknown, fieldName: string): Date {
    if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
        throw new TelemetryValidationError([`${fieldName} must be an ISO-8601 date string.`]);
    }
    return new Date(value);
}
