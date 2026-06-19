import type { Vehicle } from '@move/shared/domain';

import type { VehicleRepository } from '../application/contracts/VehicleRepository';

/**
 * In-memory implementation of the vehicle catalog (F10).
 */
export class InMemoryVehicleRepository implements VehicleRepository {
    private readonly vehiclesById = new Map<string, Vehicle>();
    private readonly vehicleIdByLicensePlate = new Map<string, string>();
    private readonly vehicleIdByGpsDeviceId = new Map<string, string>();

    constructor(seed: Vehicle[] = []) {
        for (const vehicle of seed) {
            this.save(vehicle);
        }
    }

    async list(): Promise<Vehicle[]> {
        return Array.from(this.vehiclesById.values());
    }

    async findById(id: string): Promise<Vehicle | null> {
        return this.vehiclesById.get(id) ?? null;
    }

    async findByLicensePlate(licensePlate: string): Promise<Vehicle | null> {
        const vehicleId = this.vehicleIdByLicensePlate.get(licensePlate);
        return vehicleId ? this.vehiclesById.get(vehicleId) ?? null : null;
    }

    async findByGpsDeviceId(gpsDeviceId: string): Promise<Vehicle | null> {
        const vehicleId = this.vehicleIdByGpsDeviceId.get(gpsDeviceId);
        return vehicleId ? this.vehiclesById.get(vehicleId) ?? null : null;
    }

    async save(vehicle: Vehicle): Promise<void> {
        const existing = this.vehiclesById.get(vehicle.id);
        if (existing) {
            this.vehicleIdByLicensePlate.delete(existing.licensePlate);
            this.vehicleIdByGpsDeviceId.delete(existing.gpsDeviceId);
        }

        const copy = { ...vehicle };
        this.vehiclesById.set(copy.id, copy);
        this.vehicleIdByLicensePlate.set(copy.licensePlate, copy.id);
        this.vehicleIdByGpsDeviceId.set(copy.gpsDeviceId, copy.id);
    }

    async delete(id: string): Promise<boolean> {
        const existing = this.vehiclesById.get(id);
        if (!existing) {
            return false;
        }

        this.vehiclesById.delete(id);
        this.vehicleIdByLicensePlate.delete(existing.licensePlate);
        this.vehicleIdByGpsDeviceId.delete(existing.gpsDeviceId);
        return true;
    }
}
