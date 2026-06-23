import type { TelemetryProjection } from '../application/ports/TelemetryProjection';

interface VehicleHttpResponse {
    id: string;
    gpsDeviceId: string;
}

interface TransferHttpResponse {
    id: string;
    status: string;
    vehicleId: string | null;
    generatesAlerts: boolean;
    goods?: Array<{ categoryId: string }>;
}

interface ZoneHttpResponse {
    id: string;
    type: 'red' | 'preferential';
    polygon: {
        type: 'Polygon';
        coordinates: number[][][];
    };
}

/**
 * One-shot catch-up from transfers HTTP when telemetry starts.
 * After bootstrap, the projection is updated only via RabbitMQ events.
 */
export async function seedTelemetryProjectionFromTransfers(
    projection: TelemetryProjection,
    transfersBaseUrl: string
): Promise<void> {
    const base = transfersBaseUrl.replace(/\/$/, '');

    const vehicles = await fetchVehicles(`${base}/transfers/vehicles`);
    for (const vehicle of vehicles) {
        await projection.registerDevice(vehicle.gpsDeviceId);
    }

    const zones = await fetchZones(`${base}/transfers/zones`);
    await projection.seedZones(
        zones.map((zone) => ({
            id: zone.id,
            type: zone.type,
            polygon: zone.polygon,
        }))
    );

    const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
    const transfers = await fetchTransfers(`${base}/transfers`);
    for (const transfer of transfers) {
        if (transfer.status !== 'in_progress' || !transfer.vehicleId) {
            continue;
        }

        const vehicle = vehicleById.get(transfer.vehicleId);
        if (!vehicle) {
            continue;
        }

        const categoryIds = [
            ...new Set((transfer.goods ?? []).map((good) => good.categoryId)),
        ];

        await projection.registerDevice(vehicle.gpsDeviceId);
        await projection.setActiveTransfer(vehicle.gpsDeviceId, {
            id: transfer.id,
            vehicleId: transfer.vehicleId,
            categoryIds,
            generatesAlerts: transfer.generatesAlerts,
        });
    }
}

async function fetchVehicles(url: string): Promise<VehicleHttpResponse[]> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load vehicles from transfers (${response.status}).`);
    }

    return (await response.json()) as VehicleHttpResponse[];
}

async function fetchZones(url: string): Promise<ZoneHttpResponse[]> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load zones from transfers (${response.status}).`);
    }

    return (await response.json()) as ZoneHttpResponse[];
}

async function fetchTransfers(url: string): Promise<TransferHttpResponse[]> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load transfers from transfers (${response.status}).`);
    }

    const body = (await response.json()) as { transfers: TransferHttpResponse[] };
    return body.transfers ?? [];
}
