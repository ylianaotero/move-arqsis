import { Router, type Request, type Response } from 'express';

import { AlertStatus } from '../domain/Alert';
import type { TelemetryModule } from '../bootstrap/telemetryModule';
import { TelemetryValidationError } from '../domain/errors';
import { asyncHandler } from './asyncHandler';

/** F16: query active alerts (used by operators and transfers F18 integration). */
export function createAlertsRouter(module: TelemetryModule): Router {
    const router = Router();

    router.get(
        '/',
        asyncHandler(async (req: Request, res: Response) => {
            const transferId = readOptionalString(req.query.transferId);
            const status = readAlertStatus(req.query.status);

            const alerts = await module.queryAlerts.list({ transferId, status });
            res.status(200).json({
                alerts: alerts.map((alert) => ({
                    id: alert.id,
                    transferId: alert.transferId,
                    type: alert.type,
                    status: alert.status,
                    description: alert.description,
                    latitude: alert.latitude,
                    longitude: alert.longitude,
                    triggeredAt: alert.triggeredAt.toISOString(),
                    resolvedAt: alert.resolvedAt?.toISOString() ?? null,
                    createdAt: alert.createdAt.toISOString(),
                })),
            });
        })
    );

    return router;
}

function readOptionalString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readAlertStatus(value: unknown): AlertStatus | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (value === AlertStatus.Active || value === AlertStatus.Resolved) {
        return value;
    }
    throw new TelemetryValidationError([
        `status must be "${AlertStatus.Active}" or "${AlertStatus.Resolved}".`,
    ]);
}
