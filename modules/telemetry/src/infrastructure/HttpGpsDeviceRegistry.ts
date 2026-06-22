import type { GpsDeviceRegistry } from '../application/ports/GpsDeviceRegistry';

interface VehicleHttpResponse {
    gpsDeviceId: string;
}

/** HTTP fallback: checks transfers vehicle list for a registered gps device id. */
export class HttpGpsDeviceRegistry implements GpsDeviceRegistry {
    constructor(private readonly transfersBaseUrl: string) {}

    async isRegistered(deviceId: string): Promise<boolean> {
        const response = await fetch(`${this.transfersBaseUrl}/transfers/vehicles`);
        if (!response.ok) {
            throw new Error(`Failed to load vehicles from transfers (${response.status}).`);
        }

        const vehicles = (await response.json()) as VehicleHttpResponse[];
        return vehicles.some((vehicle) => vehicle.gpsDeviceId === deviceId);
    }
}
