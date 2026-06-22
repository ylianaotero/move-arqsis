import { collectPageValidationErrors, DEFAULT_PAGE_SIZE, type QueryPage } from '@move/shared/application';

import { TransfersValidationError } from '../domain/errors';
import type { Transfer } from '../domain/Transfer';
import type { Vehicle } from '../domain/Vehicle';
import type { ActiveTransferListItem } from './ports/ActiveTransferListItem';
import type { TransferQueryFilter } from './ports/TransferQueryFilter';
import type { TransferRepository } from './ports/TransferRepository';
import type { VehicleRepository } from './ports/VehicleRepository';

export interface QueryTransfersDeps {
    repository: TransferRepository;
    vehicleRepository: VehicleRepository;
}

export type ListActiveTransfersInput = Omit<TransferQueryFilter, 'page' | 'pageSize' | 'active'> & {
    page?: number;
    pageSize?: number;
};

export class QueryTransfers {
    constructor(private readonly deps: QueryTransfersDeps) {}

    async list(): Promise<Transfer[]> {
        return this.deps.repository.list();
    }

    async getById(transferId: string): Promise<Transfer | null> {
        return this.deps.repository.findById(transferId.trim());
    }

    async listActive(filter: ListActiveTransfersInput): Promise<QueryPage<ActiveTransferListItem>> {
        const normalizedFilter = this.normalizeFilter(filter);
        this.validateFilter(normalizedFilter);

        const page = await this.deps.repository.query(normalizedFilter);
        const vehiclesById = await this.loadVehiclesById(page.items);

        return {
            ...page,
            items: page.items.map((transfer) =>
                toActiveTransferListItem(transfer, vehiclesById)
            ),
        };
    }

    private normalizeFilter(filter: ListActiveTransfersInput): TransferQueryFilter {
        return {
            active: true,
            vehicleId: this.optionalTrimmedId(filter.vehicleId),
            driverId: this.optionalTrimmedId(filter.driverId),
            categoryId: this.optionalTrimmedId(filter.categoryId),
            page: filter.page ?? 1,
            pageSize: filter.pageSize ?? DEFAULT_PAGE_SIZE,
        };
    }

    private validateFilter(filter: TransferQueryFilter): void {
        const errors = collectPageValidationErrors(filter.page, filter.pageSize);
        if (errors.length > 0) {
            throw new TransfersValidationError(errors);
        }
    }

    private optionalTrimmedId(value: string | undefined): string | undefined {
        const trimmed = value?.trim();
        return trimmed === '' ? undefined : trimmed;
    }

    private async loadVehiclesById(transfers: Transfer[]): Promise<Map<string, Vehicle>> {
        const vehicleIds = [
            ...new Set(
                transfers
                    .map((transfer) => transfer.vehicleId)
                    .filter((vehicleId): vehicleId is string => vehicleId !== null)
            ),
        ];

        const vehicles = await Promise.all(
            vehicleIds.map((vehicleId) => this.deps.vehicleRepository.findById(vehicleId))
        );

        const byId = new Map<string, Vehicle>();
        for (const vehicle of vehicles) {
            if (vehicle) {
                byId.set(vehicle.id, vehicle);
            }
        }
        return byId;
    }
}

function toActiveTransferListItem(
    transfer: Transfer,
    vehiclesById: Map<string, Vehicle>
): ActiveTransferListItem {
    const vehicle = transfer.vehicleId ? vehiclesById.get(transfer.vehicleId) : undefined;

    return {
        id: transfer.id,
        origin: transfer.origin,
        destination: transfer.destination,
        status: transfer.status,
        vehicle: vehicle
            ? {
                  id: vehicle.id,
                  licensePlate: vehicle.licensePlate,
                  type: vehicle.type,
              }
            : null,
        driver: transfer.driverId ? { id: transfer.driverId } : null,
    };
}

export type ActiveTransferQueryPage = QueryPage<ActiveTransferListItem>;
