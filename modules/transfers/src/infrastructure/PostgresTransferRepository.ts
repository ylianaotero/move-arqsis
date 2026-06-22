import type pg from 'pg';

import type { TransferRepository } from '../application/ports/TransferRepository';
import {
    TransferStatus,
    type Transfer,
    type TransferGoodSnapshot,
} from '../domain/Transfer';

interface TransferRow {
    id: string;
    booking_id: string;
    customer_id: string;
    status: string;
    created_at: Date;
    scheduled_at: Date;
    origin: string;
    destination: string;
    goods: TransferGoodSnapshot[];
    vehicle_id: string | null;
    driver_id: string | null;
    assigned_at: Date | null;
    started_at: Date | null;
    completed_at: Date | null;
    generates_alerts: boolean;
}

export class PostgresTransferRepository implements TransferRepository {
    constructor(private readonly pool: pg.Pool) {}

    async save(transfer: Transfer): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO transfers (
                id, booking_id, customer_id, status, created_at,
                scheduled_at, origin, destination, goods,
                vehicle_id, driver_id, assigned_at, started_at, completed_at,
                generates_alerts,
                generates_alerts
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
            ON CONFLICT (id) DO UPDATE SET
                booking_id = EXCLUDED.booking_id,
                customer_id = EXCLUDED.customer_id,
                status = EXCLUDED.status,
                created_at = EXCLUDED.created_at,
                scheduled_at = EXCLUDED.scheduled_at,
                origin = EXCLUDED.origin,
                destination = EXCLUDED.destination,
                goods = EXCLUDED.goods,
                vehicle_id = EXCLUDED.vehicle_id,
                driver_id = EXCLUDED.driver_id,
                assigned_at = EXCLUDED.assigned_at,
                started_at = EXCLUDED.started_at,
                completed_at = EXCLUDED.completed_at,
                generates_alerts = EXCLUDED.generates_alerts
            `,
            [
                transfer.id,
                transfer.bookingId,
                transfer.customerId,
                transfer.status,
                transfer.createdAt,
                transfer.scheduledAt,
                transfer.origin,
                transfer.destination,
                JSON.stringify(transfer.goods),
                transfer.vehicleId,
                transfer.driverId,
                transfer.assignedAt,
                transfer.startedAt,
                transfer.completedAt,
                transfer.generatesAlerts,
            ]
        );
    }

    async findById(id: string): Promise<Transfer | null> {
        const result = await this.pool.query<TransferRow>(
            `
            SELECT
                id, booking_id, customer_id, status, created_at,
                scheduled_at, origin, destination, goods,
                vehicle_id, driver_id, assigned_at, started_at, completed_at,
                generates_alerts
            FROM transfers
            WHERE id = $1
            `,
            [id]
        );
        const row = result.rows[0];
        return row ? mapTransferRow(row) : null;
    }

    async findByBookingId(bookingId: string): Promise<Transfer | null> {
        const result = await this.pool.query<TransferRow>(
            `
            SELECT
                id, booking_id, customer_id, status, created_at,
                scheduled_at, origin, destination, goods,
                vehicle_id, driver_id, assigned_at, started_at, completed_at,
                generates_alerts
            FROM transfers
            WHERE booking_id = $1
            `,
            [bookingId]
        );
        const row = result.rows[0];
        return row ? mapTransferRow(row) : null;
    }

    async list(): Promise<Transfer[]> {
        const result = await this.pool.query<TransferRow>(
            `
            SELECT
                id, booking_id, customer_id, status, created_at,
                scheduled_at, origin, destination, goods,
                vehicle_id, driver_id, assigned_at, started_at, completed_at,
                generates_alerts
            FROM transfers
            ORDER BY created_at DESC
            `
        );
        return result.rows.map(mapTransferRow);
    }

    async findScheduleConflicts(
        resource: 'vehicle' | 'driver',
        resourceId: string,
        scheduledAt: Date,
        excludeTransferId?: string
    ): Promise<Transfer[]> {
        const column = resource === 'vehicle' ? 'vehicle_id' : 'driver_id';
        const result = await this.pool.query<TransferRow>(
            `
            SELECT
                id, booking_id, customer_id, status, created_at,
                scheduled_at, origin, destination, goods,
                vehicle_id, driver_id, assigned_at, started_at, completed_at,
                generates_alerts
            FROM transfers
            WHERE ${column} = $1
              AND scheduled_at = $2
              AND status IN ($3, $4)
              AND ($5::text IS NULL OR id <> $5)
            `,
            [
                resourceId,
                scheduledAt,
                TransferStatus.Assigned,
                TransferStatus.InProgress,
                excludeTransferId ?? null,
            ]
        );
        return result.rows.map(mapTransferRow);
    }
}

function mapTransferRow(row: TransferRow): Transfer {
    return {
        id: row.id,
        bookingId: row.booking_id,
        customerId: row.customer_id,
        status: row.status as TransferStatus,
        createdAt: row.created_at,
        scheduledAt: row.scheduled_at,
        origin: row.origin,
        destination: row.destination,
        goods: row.goods ?? [],
        vehicleId: row.vehicle_id,
        driverId: row.driver_id,
        assignedAt: row.assigned_at,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        generatesAlerts: row.generates_alerts,
    };
}
