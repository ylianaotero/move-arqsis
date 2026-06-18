import type pg from 'pg';

import type { TransferRepository } from '../application/ports/TransferRepository';
import { TransferStatus, type Transfer } from '../domain/Transfer';

interface TransferRow {
    id: string;
    booking_id: string;
    customer_id: string;
    status: string;
    created_at: Date;
}

export class PostgresTransferRepository implements TransferRepository {
    constructor(private readonly pool: pg.Pool) {}

    async save(transfer: Transfer): Promise<void> {
        await this.pool.query(
            `
            INSERT INTO transfers (id, booking_id, customer_id, status, created_at)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (id) DO UPDATE SET
                booking_id = EXCLUDED.booking_id,
                customer_id = EXCLUDED.customer_id,
                status = EXCLUDED.status,
                created_at = EXCLUDED.created_at
            `,
            [
                transfer.id,
                transfer.bookingId,
                transfer.customerId,
                transfer.status,
                transfer.createdAt,
            ]
        );
    }

    async findByBookingId(bookingId: string): Promise<Transfer | null> {
        const result = await this.pool.query<TransferRow>(
            `
            SELECT id, booking_id, customer_id, status, created_at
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
            SELECT id, booking_id, customer_id, status, created_at
            FROM transfers
            ORDER BY created_at DESC
            `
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
    };
}
