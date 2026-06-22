import type {
    ActiveTransferLookup,
    ActiveTransferSummary,
} from '../application/ports/ActiveTransferLookup';

interface TransferHttpResponse {
    id: string;
    status: string;
    vehicleId: string | null;
    generatesAlerts: boolean;
    goods?: Array<{ categoryId: string }>;
}

interface VehicleHttpResponse {
    id: string;
    gpsDeviceId: string;
}

/** HTTP fallback for active transfer lookup (prefer RabbitMQ read model). */
export class HttpActiveTransferLookup implements ActiveTransferLookup {
    constructor(private readonly transfersBaseUrl: string) {}

    async findInProgressByDeviceId(deviceId: string): Promise<ActiveTransferSummary | null> {
        const vehicle = await this.findVehicleByDeviceId(deviceId);
        if (!vehicle) {
            return null;
        }

        const transfers = await this.listTransfers();
        const activeTransfer = transfers.find(
            (transfer) =>
                transfer.status === 'in_progress' && transfer.vehicleId === vehicle.id
        );
        if (!activeTransfer) {
            return null;
        }

        const categoryIds = [
            ...new Set((activeTransfer.goods ?? []).map((good) => good.categoryId)),
        ];

        return {
            id: activeTransfer.id,
            vehicleId: activeTransfer.vehicleId,
            categoryIds,
            generatesAlerts: activeTransfer.generatesAlerts,
        };
    }

    private async findVehicleByDeviceId(deviceId: string): Promise<VehicleHttpResponse | null> {
        const response = await fetch(`${this.transfersBaseUrl}/transfers/vehicles`);
        if (!response.ok) {
            throw new Error(`Failed to load vehicles from transfers (${response.status}).`);
        }

        const vehicles = (await response.json()) as VehicleHttpResponse[];
        return vehicles.find((vehicle) => vehicle.gpsDeviceId === deviceId) ?? null;
    }

    private async listTransfers(): Promise<TransferHttpResponse[]> {
        const response = await fetch(`${this.transfersBaseUrl}/transfers`);
        if (!response.ok) {
            throw new Error(`Failed to load transfers (${response.status}).`);
        }

        const body = (await response.json()) as { transfers: TransferHttpResponse[] };
        return body.transfers ?? [];
    }
}
