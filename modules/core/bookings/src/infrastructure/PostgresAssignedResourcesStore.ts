import type pg from 'pg';

import type {
    AssignedResources,
    AssignedResourcesStore,
} from '../application/ports/AssignedResourcesStore';

interface AssignedResourcesRow {
    assigned_transfer_id: string | null;
    assigned_vehicle_id: string | null;
    assigned_driver_id: string | null;
    assigned_at: Date | null;
}

export class PostgresAssignedResourcesStore implements AssignedResourcesStore {
    constructor(private readonly pool: pg.Pool) {}

    async set(bookingId: string, resources: AssignedResources): Promise<void> {
        await this.pool.query(
            `
            UPDATE core.bookings
            SET assigned_transfer_id = $2,
                assigned_vehicle_id = $3,
                assigned_driver_id = $4,
                assigned_at = $5
            WHERE id = $1
            `,
            [
                bookingId,
                resources.transferId,
                resources.vehicleId,
                resources.driverId,
                resources.assignedAt,
            ]
        );
    }

    async get(bookingId: string): Promise<AssignedResources | null> {
        const result = await this.pool.query<AssignedResourcesRow>(
            `
            SELECT assigned_transfer_id, assigned_vehicle_id, assigned_driver_id, assigned_at
            FROM core.bookings
            WHERE id = $1
            `,
            [bookingId]
        );

        const row = result.rows[0];
        if (!row?.assigned_transfer_id || !row.assigned_vehicle_id || !row.assigned_driver_id || !row.assigned_at) {
            return null;
        }

        return {
            transferId: row.assigned_transfer_id,
            vehicleId: row.assigned_vehicle_id,
            driverId: row.assigned_driver_id,
            assignedAt: row.assigned_at,
        };
    }
}
