import { Router, type Request, type Response } from 'express';

import type { TransfersModule } from '../bootstrap/transfersModule';
import { TransfersValidationError } from '../domain/errors';
import { TransferStatus, type Transfer } from '../domain/Transfer';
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
        asyncHandler(async (_req: Request, res: Response) => {
            const transfers = await module.queryTransfers.list();
            res.status(200).json({ transfers: transfers.map(serializeTransfer) });
        })
    );

    router
        .route('/:transferId')
        .get(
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

async function patchTransfer(
    module: TransfersModule,
    transferId: string,
    body: PatchTransferBody
): Promise<Transfer> {
    const hasStatus = body.status !== undefined;
    const hasVehicleId = body.vehicleId !== undefined;

    if (hasStatus && hasVehicleId) {
        throw new TransfersValidationError([
            'Provide either assignment fields (vehicleId, driverId) or status, not both.',
        ]);
    }

    if (hasStatus) {
        if (body.status !== TransferStatus.InProgress) {
            throw new TransfersValidationError([
                `Unsupported status transition: ${String(body.status)}.`,
            ]);
        }
        const driverId = typeof body.driverId === 'string' ? body.driverId : '';
        return module.startTransfer.execute({ transferId, driverId });
    }

    if (hasVehicleId || body.driverId !== undefined) {
        const vehicleId = typeof body.vehicleId === 'string' ? body.vehicleId : '';
        const driverId = typeof body.driverId === 'string' ? body.driverId : '';
        return module.assignVehicleAndDriver.execute({ transferId, vehicleId, driverId });
    }

    throw new TransfersValidationError([
        'PATCH requires either vehicleId and driverId (F12) or status in_progress with driverId (F13).',
    ]);
}

function serializeTransfer(transfer: Transfer): object {
    return {
        id: transfer.id,
        bookingId: transfer.bookingId,
        customerId: transfer.customerId,
        status: transfer.status,
        scheduledAt: transfer.scheduledAt.toISOString(),
        origin: transfer.origin,
        destination: transfer.destination,
        goods: transfer.goods,
        vehicleId: transfer.vehicleId,
        driverId: transfer.driverId,
        assignedAt: transfer.assignedAt?.toISOString() ?? null,
        startedAt: transfer.startedAt?.toISOString() ?? null,
        createdAt: transfer.createdAt.toISOString(),
        ...(transfer.status === TransferStatus.Assigned ||
        transfer.status === TransferStatus.InProgress
            ? { assignedResources: { vehicleId: transfer.vehicleId, driverId: transfer.driverId } }
            : {}),
    };
}
