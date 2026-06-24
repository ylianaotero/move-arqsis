import {
    buildQueryPage,
    collectPageValidationErrors,
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
    slicePage,
    type QueryPage,
} from '@move/shared/application';

import { TransfersValidationError } from '../domain/errors';
import { serializeTransferRoutePoint } from '../domain/transferRoute';
import type { Transfer } from '../domain/Transfer';
import type { Vehicle } from '../domain/Vehicle';
import type { ActiveAlertSummary } from './ports/ActiveAlertSummary';
import type { ActiveAlertsLookup } from './ports/ActiveAlertsLookup';
import type {
    ActiveTransferAlertSummary,
    ActiveTransferListItem,
} from './ports/ActiveTransferListItem';
import type { TransferQueryFilter } from './ports/TransferQueryFilter';
import type { TransferRepository } from './ports/TransferRepository';
import type { VehicleRepository } from './ports/VehicleRepository';

export interface QueryTransfersDeps {
    repository: TransferRepository;
    vehicleRepository: VehicleRepository;
    activeAlertsLookup?: ActiveAlertsLookup;
}

export type ListActiveTransfersInput = Omit<
    TransferQueryFilter,
    'page' | 'pageSize' | 'active'
> & {
    page?: number;
    pageSize?: number;
    hasActiveAlerts?: boolean;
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

        const alertsByTransferId = await this.loadAlertsByTransferId();

        if (filter.hasActiveAlerts !== undefined) {
            const allTransfers = await this.fetchAllActiveTransfers(normalizedFilter);
            const vehiclesById = await this.loadVehiclesById(allTransfers);
            const enriched = allTransfers.map((transfer) =>
                toActiveTransferListItem(transfer, vehiclesById, alertsByTransferId)
            );
            const filtered = enriched.filter((item) =>
                filter.hasActiveAlerts ? item.hasActiveAlerts : !item.hasActiveAlerts
            );

            return buildQueryPage(
                slicePage(filtered, normalizedFilter.page, normalizedFilter.pageSize),
                normalizedFilter.page,
                normalizedFilter.pageSize,
                filtered.length
            );
        }

        const page = await this.deps.repository.query(normalizedFilter);
        const vehiclesById = await this.loadVehiclesById(page.items);

        return {
            ...page,
            items: page.items.map((transfer) =>
                toActiveTransferListItem(transfer, vehiclesById, alertsByTransferId)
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

    private async loadAlertsByTransferId(): Promise<Map<string, ActiveAlertSummary[]>> {
        const lookup = this.deps.activeAlertsLookup;
        if (!lookup) {
            return new Map();
        }

        const alerts = await lookup.listActive();
        const byTransferId = new Map<string, ActiveAlertSummary[]>();

        for (const alert of alerts) {
            const existing = byTransferId.get(alert.transferId) ?? [];
            existing.push(alert);
            byTransferId.set(alert.transferId, existing);
        }

        return byTransferId;
    }

    private async fetchAllActiveTransfers(filter: TransferQueryFilter): Promise<Transfer[]> {
        const all: Transfer[] = [];
        let page = 1;

        while (true) {
            const result = await this.deps.repository.query({
                ...filter,
                page,
                pageSize: MAX_PAGE_SIZE,
            });
            all.push(...result.items);

            if (page >= result.totalPages) {
                break;
            }
            page += 1;
        }

        return all;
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
    vehiclesById: Map<string, Vehicle>,
    alertsByTransferId: Map<string, ActiveAlertSummary[]>
): ActiveTransferListItem {
    const vehicle = transfer.vehicleId ? vehiclesById.get(transfer.vehicleId) : undefined;
    const activeAlerts = (alertsByTransferId.get(transfer.id) ?? []).map(toActiveTransferAlertSummary);

    return {
        id: transfer.id,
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
        status: transfer.status,
        vehicle: vehicle
            ? {
                  id: vehicle.id,
                  licensePlate: vehicle.licensePlate,
                  type: vehicle.type,
              }
            : null,
        driver: transfer.driverId ? { id: transfer.driverId } : null,
        hasActiveAlerts: activeAlerts.length > 0,
        activeAlerts,
    };
}

function toActiveTransferAlertSummary(alert: ActiveAlertSummary): ActiveTransferAlertSummary {
    return {
        id: alert.id,
        type: alert.type,
        description: alert.description,
        triggeredAt: alert.triggeredAt.toISOString(),
    };
}

export type ActiveTransferQueryPage = QueryPage<ActiveTransferListItem>;
