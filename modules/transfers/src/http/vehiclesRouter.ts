import { Router, type Request, type Response } from 'express';

import type { Vehicle } from '../domain/Vehicle';
import { TransfersValidationError } from '../domain/errors';
import type { TransfersModule } from '../bootstrap/transfersModule';
import { Role } from '@move/shared/domain';
import { requireRole } from '@move/shared/infrastructure';
import { asyncHandler } from './asyncHandler';
import { methodNotAllowed } from './methodNotAllowed';

interface VehicleRequestBody {
    licensePlate?: unknown;
    type?: unknown;
    capacity?: unknown;
    available?: unknown;
    gpsDeviceId?: unknown;
    customCharacteristics?: unknown;
}

/** F10: admin CRUD for vehicles under /transfers/vehicles. */
export function createVehiclesRouter(module: TransfersModule): Router {
    const router = Router();

    router
        .route('/')
        .get(
            requireRole([Role.Administrator, Role.Operator]) as any,
            asyncHandler(async (_req: Request, res: Response) => {
                const vehicles = await module.manageVehicles.list();
                res.status(200).json(vehicles.map(serializeVehicle));
            })
        )
        .post(
            requireRole([Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const vehicle = await module.manageVehicles.create(parseVehicleBody(req.body));
                res.status(201).json(serializeVehicle(vehicle));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'POST']);
        });

    router
        .route('/:vehicleId')
        .get(
            requireRole([Role.Administrator, Role.Operator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const vehicle = await module.manageVehicles.get(req.params.vehicleId);
                res.status(200).json(serializeVehicle(vehicle));
            })
        )
        .put(
            requireRole([Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const vehicle = await module.manageVehicles.update({
                    vehicleId: req.params.vehicleId,
                    ...parseVehicleBody(req.body),
                });
                res.status(200).json(serializeVehicle(vehicle));
            })
        )
        .delete(
            requireRole([Role.Administrator]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                await module.manageVehicles.delete(req.params.vehicleId);
                res.status(204).send();
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'PUT', 'DELETE']);
        });

    return router;
}

function parseVehicleBody(rawBody: unknown): {
    licensePlate: string;
    type: string;
    capacity: number;
    available: boolean;
    gpsDeviceId: string;
    customCharacteristics?: Record<string, string>;
} {
    const body = (rawBody ?? {}) as VehicleRequestBody;
    return {
        licensePlate: requireString(body.licensePlate, 'licensePlate'),
        type: requireString(body.type, 'type'),
        capacity: requireNumber(body.capacity, 'capacity'),
        available: requireBoolean(body.available, 'available'),
        gpsDeviceId: requireString(body.gpsDeviceId, 'gpsDeviceId'),
        customCharacteristics: optionalStringRecord(body.customCharacteristics, 'customCharacteristics'),
    };
}

function requireString(value: unknown, fieldName: string): string {
    if (typeof value !== 'string') {
        throw new TransfersValidationError([`${fieldName} must be a string.`]);
    }
    return value;
}

function requireBoolean(value: unknown, fieldName: string): boolean {
    if (typeof value !== 'boolean') {
        throw new TransfersValidationError([`${fieldName} must be a boolean.`]);
    }
    return value;
}

function requireNumber(value: unknown, fieldName: string): number {
    if (typeof value !== 'number' || Number.isNaN(value)) {
        throw new TransfersValidationError([`${fieldName} must be a number.`]);
    }
    return value;
}

function optionalStringRecord(
    value: unknown,
    fieldName: string
): Record<string, string> | undefined {
    if (value === undefined || value === null) {
        return undefined;
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
        throw new TransfersValidationError([`${fieldName} must be an object.`]);
    }
    const record = value as Record<string, unknown>;
    for (const [key, entry] of Object.entries(record)) {
        if (typeof entry !== 'string') {
            throw new TransfersValidationError([`${fieldName}.${key} must be a string.`]);
        }
    }
    return record as Record<string, string>;
}

function serializeVehicle(vehicle: Vehicle): object {
    return {
        id: vehicle.id,
        licensePlate: vehicle.licensePlate,
        type: vehicle.type,
        capacity: vehicle.capacity,
        available: vehicle.available,
        gpsDeviceId: vehicle.gpsDeviceId,
        customCharacteristics: vehicle.customCharacteristics,
        createdAt: vehicle.createdAt.toISOString(),
        updatedAt: vehicle.updatedAt.toISOString(),
    };
}
