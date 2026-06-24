import { Router, type Request, type Response } from 'express';

import type { TransfersModule } from '../bootstrap/transfersModule';
import { TransfersValidationError } from '../domain/errors';
import { TransferStatus, type Transfer } from '../domain/Transfer';
import { serializeTransferRoutePoint } from '../domain/transferRoute';
import { Role } from '@move/shared/domain';
import { requireRole } from '@move/shared/infrastructure';
import type { ActiveTransferListItem } from '../application/ports/ActiveTransferListItem';
import type { ListActiveTransfersInput } from '../application/QueryTransfers';
import { asyncHandler } from './asyncHandler';
import { methodNotAllowed } from './methodNotAllowed';

interface PatchTransferBody {
    vehicleId?: unknown;
    driverId?: unknown;
    status?: unknown;
}

export function createTransfersRouter(module: TransfersModule): Router {
    const router = Router();

    router.get(
        '/',
        requireRole([Role.Operator, Role.Administrator, Role.Driver]) as any,
        asyncHandler(async (req: Request, res: Response) => {
            if (parseActiveQueryFlag(req.query.active)) {
                const page = await module.queryTransfers.listActive(parseActiveTransferListQuery(req.query));
                res.status(200).json({
                    items: page.items.map(serializeActiveTransferListItem),
                    page: page.page,
                    pageSize: page.pageSize,
                    totalItems: page.totalItems,
                    totalPages: page.totalPages,
                });
                return;
            }

            const transfers = await module.queryTransfers.list();
            res.status(200).json({ transfers: transfers.map(serializeTransfer) });
        })
    );

    router
        .route('/:transferId')
        .get(
            requireRole([Role.Operator, Role.Administrator, Role.Driver]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const transfer = await module.queryTransfers.getById(req.params.transferId);
                if (!transfer) {
                    res.status(404).json({ error: 'Transfer does not exist.' });
                    return;
                }
                res.status(200).json(serializeTransfer(transfer));
            })
        )
        .patch(
            requireRole([Role.Operator, Role.Driver]) as any,
            asyncHandler(async (req: Request, res: Response) => {
                const body = (req.body ?? {}) as PatchTransferBody;
                const transfer = await patchTransfer(module, req.params.transferId, body);
                res.status(200).json(serializeTransfer(transfer));
            })
        )
        .all((_req: Request, res: Response) => {
            methodNotAllowed(res, ['GET', 'PATCH']);
        });

    return router;
}

function parseActiveQueryFlag(value: unknown): boolean {
    return value === 'true';
}

function parseActiveTransferListQuery(query: Request['query']): ListActiveTransfersInput {
    return {
        vehicleId: parseOptionalQueryString(query.vehicleId),
        driverId: parseOptionalQueryString(query.driverId),
        categoryId: parseOptionalQueryString(query.categoryId),
        hasActiveAlerts: parseOptionalQueryBoolean(query.hasActiveAlerts),
        page: parseOptionalQueryPage(query.page),
        pageSize: parseOptionalQueryPageSize(query.pageSize),
    };
}

function parseOptionalQueryBoolean(value: unknown): boolean | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (value === 'true') {
        return true;
    }
    if (value === 'false') {
        return false;
    }
    throw new TransfersValidationError(['hasActiveAlerts must be "true" or "false".']);
}

function parseOptionalQueryString(value: unknown): string | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string' || value.trim().length === 0) {
        throw new TransfersValidationError(['Query string filters must be non-empty strings.']);
    }
    return value;
}

function parseOptionalQueryPage(value: unknown): number | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
        throw new TransfersValidationError(['page must be a positive integer.']);
    }
    return Number.parseInt(value, 10);
}

function parseOptionalQueryPageSize(value: unknown): number | undefined {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
        throw new TransfersValidationError(['pageSize must be a positive integer.']);
    }
    return Number.parseInt(value, 10);
}

async function patchTransfer(
    module: TransfersModule,
    transferId: string,
    body: PatchTransferBody
): Promise<Transfer> {
    const hasStatus = body.status !== undefined;
    const hasVehicleId = body.vehicleId !== undefined;

    if (hasStatus) {
        const driverId = typeof body.driverId === 'string' ? body.driverId : '';
        const vehicleId = typeof body.vehicleId === 'string' ? body.vehicleId : '';

        if (body.status === TransferStatus.InProgress) {
            return module.startTransfer.execute({ transferId, driverId, vehicleId });
        }
        if (body.status === TransferStatus.Completed) {
            return module.completeTransfer.execute({ transferId, driverId, vehicleId });
        }

        throw new TransfersValidationError([
            `Unsupported status transition: ${String(body.status)}.`,
        ]);
    }

    if (hasVehicleId || body.driverId !== undefined) {
        const vehicleId = typeof body.vehicleId === 'string' ? body.vehicleId : '';
        const driverId = typeof body.driverId === 'string' ? body.driverId : '';
        return module.assignVehicleAndDriver.execute({ transferId, vehicleId, driverId });
    }

    throw new TransfersValidationError([
        'PATCH requires either vehicleId and driverId (F12), status in_progress with driverId and vehicleId (F13), or status completed with driverId and vehicleId (F17).',
    ]);
}

function serializeActiveTransferListItem(item: ActiveTransferListItem): object {
    return {
        id: item.id,
        origin: item.origin,
        destination: item.destination,
        status: item.status,
        vehicle: item.vehicle,
        driver: item.driver,
        hasActiveAlerts: item.hasActiveAlerts,
        activeAlerts: item.activeAlerts,
    };
}

function serializeTransfer(transfer: Transfer): object {
    return {
        id: transfer.id,
        bookingId: transfer.bookingId,
        customerId: transfer.customerId,
        status: transfer.status,
        scheduledAt: transfer.scheduledAt.toISOString(),
        origin: serializeTransferRoutePoint(
            transfer.origin,
            transfer.originLatitude,
            transfer.originLongitude
        ),
        destination: serializeTransferRoutePoint(
            transfer.destination,
            transfer.destinationLatitude,
            transfer.destinationLongitude
        ),
        goods: transfer.goods,
        generatesAlerts: transfer.generatesAlerts,
        vehicleId: transfer.vehicleId,
        driverId: transfer.driverId,
        assignedAt: transfer.assignedAt?.toISOString() ?? null,
        startedAt: transfer.startedAt?.toISOString() ?? null,
        completedAt: transfer.completedAt?.toISOString() ?? null,
        createdAt: transfer.createdAt.toISOString(),
        ...(transfer.status === TransferStatus.Assigned ||
        transfer.status === TransferStatus.InProgress
            ? { assignedResources: { vehicleId: transfer.vehicleId, driverId: transfer.driverId } }
            : {}),
    };
}
