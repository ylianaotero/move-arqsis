import type pg from 'pg';

import type { BookingCategorySnapshot } from '@move/shared/domain';
import { buildQueryPage, pageOffset } from '@move/shared/application';

import type { TransferRepository } from '../application/ports/TransferRepository';
import type { TransferQueryFilter, TransferQueryPage } from '../application/ports/TransferQueryFilter';
import { ACTIVE_TRANSFER_STATUSES } from '../domain/activeTransfers';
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
    origin_latitude: number | null;
    origin_longitude: number | null;
    destination: string;
    destination_latitude: number | null;
    destination_longitude: number | null;
    goods: TransferGoodSnapshot[];
    vehicle_id: string | null;
    driver_id: string | null;
    assigned_at: Date | null;
    started_at: Date | null;
    completed_at: Date | null;
    generates_alerts: boolean;
    categories: BookingCategorySnapshot[];
}

const TRANSFER_COLUMNS = `
    id, booking_id, customer_id, status, created_at,
    scheduled_at, origin, origin_latitude, origin_longitude,
    destination, destination_latitude, destination_longitude, goods,
    vehicle_id, driver_id, assigned_at, started_at, completed_at,
    generates_alerts, categories
`;

export class PostgresTransferRepository implements TransferRepository {
    constructor(private readonly pool: pg.Pool) {}

    async save(transfer: Transfer): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO transfers (
                id, booking_id, customer_id, status, created_at,
                scheduled_at, origin, origin_latitude, origin_longitude,
                destination, destination_latitude, destination_longitude, goods,
                vehicle_id, driver_id, assigned_at, started_at, completed_at,
                generates_alerts, categories
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
            ON CONFLICT (id) DO UPDATE SET
                booking_id = EXCLUDED.booking_id,
                customer_id = EXCLUDED.customer_id,
                status = EXCLUDED.status,
                created_at = EXCLUDED.created_at,
                scheduled_at = EXCLUDED.scheduled_at,
                origin = EXCLUDED.origin,
                origin_latitude = EXCLUDED.origin_latitude,
                origin_longitude = EXCLUDED.origin_longitude,
                destination = EXCLUDED.destination,
                destination_latitude = EXCLUDED.destination_latitude,
                destination_longitude = EXCLUDED.destination_longitude,
                goods = EXCLUDED.goods,
                vehicle_id = EXCLUDED.vehicle_id,
                driver_id = EXCLUDED.driver_id,
                assigned_at = EXCLUDED.assigned_at,
                started_at = EXCLUDED.started_at,
                completed_at = EXCLUDED.completed_at,
                generates_alerts = EXCLUDED.generates_alerts,
                categories = EXCLUDED.categories
            `,
            [
                transfer.id,
                transfer.bookingId,
                transfer.customerId,
                transfer.status,
                transfer.createdAt,
                transfer.scheduledAt,
                transfer.origin,
                transfer.originLatitude,
                transfer.originLongitude,
                transfer.destination,
                transfer.destinationLatitude,
                transfer.destinationLongitude,
                JSON.stringify(transfer.goods),
                transfer.vehicleId,
                transfer.driverId,
                transfer.assignedAt,
                transfer.startedAt,
                transfer.completedAt,
                transfer.generatesAlerts,
                JSON.stringify(transfer.categories),
            ]
        );
    }

    async findById(id: string): Promise<Transfer | null> {
        const result = await this.pool.query<TransferRow>(
            `
            SELECT ${TRANSFER_COLUMNS}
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
            SELECT ${TRANSFER_COLUMNS}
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
            SELECT ${TRANSFER_COLUMNS}
            FROM transfers
            ORDER BY created_at DESC
            `
        );
        return result.rows.map(mapTransferRow);
    }

    async query(filter: TransferQueryFilter): Promise<TransferQueryPage> {
        const whereClauses: string[] = [];
        const params: unknown[] = [];

        if (filter.active === true) {
            params.push(ACTIVE_TRANSFER_STATUSES);
            whereClauses.push(`status = ANY($${params.length}::text[])`);
        }

        if (filter.vehicleId !== undefined) {
            params.push(filter.vehicleId);
            whereClauses.push(`vehicle_id = $${params.length}`);
        }

        if (filter.driverId !== undefined) {
            params.push(filter.driverId);
            whereClauses.push(`driver_id = $${params.length}`);
        }

        if (filter.categoryId !== undefined) {
            params.push(JSON.stringify([{ categoryId: filter.categoryId }]));
            whereClauses.push(`goods @> $${params.length}::jsonb`);
        }

        const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

        const countResult = await this.pool.query<{ count: string }>(
            `SELECT COUNT(*)::text AS count FROM transfers ${whereSql}`,
            params
        );
        const totalItems = Number.parseInt(countResult.rows[0]?.count ?? '0', 10);
        const offset = pageOffset(filter.page, filter.pageSize);

        params.push(offset, filter.pageSize);
        const offsetParam = params.length - 1;
        const limitParam = params.length;

        const result = await this.pool.query<TransferRow>(
            `
            SELECT ${TRANSFER_COLUMNS}
            FROM transfers
            ${whereSql}
            ORDER BY started_at DESC NULLS LAST,
                     assigned_at DESC NULLS LAST,
                     created_at DESC,
                     id DESC
            OFFSET $${offsetParam}
            LIMIT $${limitParam}
            `,
            params
        );

        return buildQueryPage(
            result.rows.map(mapTransferRow),
            filter.page,
            filter.pageSize,
            totalItems
        );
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
            SELECT ${TRANSFER_COLUMNS}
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
        originLatitude: row.origin_latitude,
        originLongitude: row.origin_longitude,
        destination: row.destination,
        destinationLatitude: row.destination_latitude,
        destinationLongitude: row.destination_longitude,
        goods: row.goods ?? [],
        vehicleId: row.vehicle_id,
        driverId: row.driver_id,
        assignedAt: row.assigned_at,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        generatesAlerts: row.generates_alerts,
        categories: row.categories ?? [],
    };
}
