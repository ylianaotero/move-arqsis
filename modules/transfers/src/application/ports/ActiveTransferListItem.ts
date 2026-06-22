import type { TransferStatus } from '../../domain/Transfer';

export interface ActiveTransferVehicleSummary {
    id: string;
    licensePlate: string;
    type: string;
}

export interface ActiveTransferDriverSummary {
    id: string;
}

export interface ActiveTransferListItem {
    id: string;
    origin: string;
    destination: string;
    status: TransferStatus;
    vehicle: ActiveTransferVehicleSummary | null;
    driver: ActiveTransferDriverSummary | null;
}
