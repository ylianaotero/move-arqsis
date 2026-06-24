import type { TransferRoutePointResponse } from '../../domain/transferRoute';
import type { TransferStatus } from '../../domain/Transfer';

export interface ActiveTransferVehicleSummary {
    id: string;
    licensePlate: string;
    type: string;
}

export interface ActiveTransferDriverSummary {
    id: string;
}

export interface ActiveTransferAlertSummary {
    id: string;
    type: string;
    description: string;
    triggeredAt: string;
}

export interface ActiveTransferListItem {
    id: string;
    origin: TransferRoutePointResponse;
    destination: TransferRoutePointResponse;
    status: TransferStatus;
    vehicle: ActiveTransferVehicleSummary | null;
    driver: ActiveTransferDriverSummary | null;
    hasActiveAlerts: boolean;
    activeAlerts: ActiveTransferAlertSummary[];
}
