import type pg from 'pg';

import type { VehicleRepository } from '../application/ports/VehicleRepository';
import type { Vehicle } from '../domain/Vehicle';

interface VehicleRow {
    id: string;
    license_plate: string;
    type: string;
    capacity: string;
    available: boolean;
    gps_device_id: string;
    custom_characteristics: Record<string, string>;
    created_at: Date;
    updated_at: Date;
}

export class PostgresVehicleRepository implements VehicleRepository {
    constructor(private readonly pool: pg.Pool) {}

    async list(): Promise<Vehicle[]> {
        const result = await this.pool.query<VehicleRow>(
            `
            SELECT id, license_plate, type, capacity, available, gps_device_id,
                   custom_characteristics, created_at, updated_at
            FROM vehicles
            ORDER BY created_at DESC
            `
        );
        return result.rows.map(mapVehicleRow);
    }

    async findById(id: string): Promise<Vehicle | null> {
        const result = await this.pool.query<VehicleRow>(
            `
            SELECT id, license_plate, type, capacity, available, gps_device_id,
                   custom_characteristics, created_at, updated_at
            FROM vehicles
            WHERE id = $1
            `,
            [id]
        );
        const row = result.rows[0];
        return row ? mapVehicleRow(row) : null;
    }

    async findByLicensePlate(licensePlate: string): Promise<Vehicle | null> {
        const result = await this.pool.query<VehicleRow>(
            `
            SELECT id, license_plate, type, capacity, available, gps_device_id,
                   custom_characteristics, created_at, updated_at
            FROM vehicles
            WHERE license_plate = $1
            `,
            [licensePlate]
        );
        const row = result.rows[0];
        return row ? mapVehicleRow(row) : null;
    }

    async findByGpsDeviceId(gpsDeviceId: string): Promise<Vehicle | null> {
        const result = await this.pool.query<VehicleRow>(
            `
            SELECT id, license_plate, type, capacity, available, gps_device_id,
                   custom_characteristics, created_at, updated_at
            FROM vehicles
            WHERE gps_device_id = $1
            `,
            [gpsDeviceId]
        );
        const row = result.rows[0];
        return row ? mapVehicleRow(row) : null;
    }

    async save(vehicle: Vehicle): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO vehicles (
                id, license_plate, type, capacity, available, gps_device_id,
                custom_characteristics, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            ON CONFLICT (id) DO UPDATE SET
                license_plate = EXCLUDED.license_plate,
                type = EXCLUDED.type,
                capacity = EXCLUDED.capacity,
                available = EXCLUDED.available,
                gps_device_id = EXCLUDED.gps_device_id,
                custom_characteristics = EXCLUDED.custom_characteristics,
                updated_at = EXCLUDED.updated_at
            `,
            [
                vehicle.id,
                vehicle.licensePlate,
                vehicle.type,
                vehicle.capacity,
                vehicle.available,
                vehicle.gpsDeviceId,
                JSON.stringify(vehicle.customCharacteristics),
                vehicle.createdAt,
                vehicle.updatedAt,
            ]
        );
    }

    async delete(id: string): Promise<boolean> {
        const result = await this.pool.query('DELETE FROM vehicles WHERE id = $1', [id]);
        return (result.rowCount ?? 0) > 0;
    }
}

function mapVehicleRow(row: VehicleRow): Vehicle {
    return {
        id: row.id,
        licensePlate: row.license_plate,
        type: row.type,
        capacity: Number(row.capacity),
        available: row.available,
        gpsDeviceId: row.gps_device_id,
        customCharacteristics: row.custom_characteristics ?? {},
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
