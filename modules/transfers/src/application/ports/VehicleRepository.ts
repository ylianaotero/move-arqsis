import type { Vehicle } from '../../domain/Vehicle';

export interface VehicleRepository {
    list(): Promise<Vehicle[]>;
    findById(id: string): Promise<Vehicle | null>;
    findByLicensePlate(licensePlate: string): Promise<Vehicle | null>;
    findByGpsDeviceId(gpsDeviceId: string): Promise<Vehicle | null>;
    save(vehicle: Vehicle): Promise<void>;
    delete(id: string): Promise<boolean>;
}
