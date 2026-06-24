import { Router, type Request, type Response } from 'express';

import type { Zone } from '../domain/Zone';
import { ZoneType } from '../domain/Zone';
import {
    geoJsonPolygonToBoundaryVertices,
    validateBoundaryVertices,
    type ZoneBoundaryVertex,
} from '../domain/zoneBoundary';
import { TransfersValidationError } from '../domain/errors';
import type { TransfersModule } from '../bootstrap/transfersModule';
import { Role } from '@move/shared/domain';
import { requireRole } from '@move/shared/infrastructure';
import { asyncHandler } from './asyncHandler';
import { methodNotAllowed } from './methodNotAllowed';

interface ZoneRequestBody {
    name?: unknown;
    type?: unknown;
    boundaryVertices?: unknown;
}

/** CRUD for geographic zones under /transfers/zones. */
export function createZonesRouter(module: TransfersModule): Router {
    const router = Router();

    router
        .route('/')
        .get(
            requireRole([Role.Administrator, Role.Operator]) as any,
            asyncHandler(async (_req: Request, res: Response) => {
                const zones = await module.manageZones.list();
                res.status(200).json(zones.map(serializeZone));
            })
        )
        .post(
            requireRole([Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const zone = await module.manageZones.create(parseZoneBody(req.body));
                res.status(201).json(serializeZone(zone));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'POST']);
        });

    router
        .route('/:zoneId')
        .get(
            requireRole([Role.Administrator, Role.Operator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const zone = await module.manageZones.get(req.params.zoneId);
                res.status(200).json(serializeZone(zone));
            })
        )
        .put(
            requireRole([Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const zone = await module.manageZones.update({
                    zoneId: req.params.zoneId,
                    ...parseZoneBody(req.body),
                });
                res.status(200).json(serializeZone(zone));
            })
        )
        .delete(
            requireRole([Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                await module.manageZones.delete(req.params.zoneId);
                res.status(204).send();
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
        });

    return router;
}

function parseZoneBody(rawBody: unknown): {
    name: string;
    type: ZoneType;
    boundaryVertices: ZoneBoundaryVertex[];
} {
    const body = (rawBody ?? {}) as ZoneRequestBody;

    if (typeof body.name !== 'string') {
        throw new TransfersValidationError(['name must be a string.']);
    }
    if (body.type !== ZoneType.Red && body.type !== ZoneType.Preferential) {
        throw new TransfersValidationError(['type must be "red" or "preferential".']);
    }

    const boundaryErrors = validateBoundaryVertices(body.boundaryVertices);
    if (boundaryErrors.length > 0) {
        throw new TransfersValidationError(boundaryErrors);
    }

    return {
        name: body.name,
        type: body.type,
        boundaryVertices: body.boundaryVertices as ZoneBoundaryVertex[],
    };
}

function serializeZone(zone: Zone): object {
    return {
        id: zone.id,
        name: zone.name,
        type: zone.type,
        boundaryVertices: geoJsonPolygonToBoundaryVertices(zone.polygon),
        polygon: zone.polygon,
        createdAt: zone.createdAt.toISOString(),
        updatedAt: zone.updatedAt.toISOString(),
    };
}
