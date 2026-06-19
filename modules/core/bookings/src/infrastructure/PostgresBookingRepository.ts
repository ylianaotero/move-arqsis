import type pg from 'pg';

import type { BookingQueryFilter, BookingQueryPage, BookingRepository } from '../application/ports/BookingRepository';
import { buildQueryPage, pageOffset } from '@move/shared/application';
import { BookingStatus, type Booking } from '../domain/Booking';
import type { Good } from '../domain/Good';

interface BookingRow {
    id: string;
    customer_id: string;
    company_id: string | null;
    origin: string;
    destination: string;
    date: Date;
    inferred_category_id: string | null;
    status: string;
    created_at: Date;
}

interface GoodRow {
    booking_id: string;
    position: number;
    description: string;
    value: string | null;
    size: string | null;
    category_id: string | null;
}

export class PostgresBookingRepository implements BookingRepository {
    constructor(private readonly pool: pg.Pool) {}

    // Save a booking and its goods. It uses a transaction to ensure consistency.
    async save(booking: Booking): Promise<void> {
        const client = await this.pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(
                `
                INSERT INTO bookings (
                    id, customer_id, company_id, origin, destination,
                    date, inferred_category_id, status, created_at
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                ON CONFLICT (id) DO UPDATE SET
                    customer_id = EXCLUDED.customer_id,
                    company_id = EXCLUDED.company_id,
                    origin = EXCLUDED.origin,
                    destination = EXCLUDED.destination,
                    date = EXCLUDED.date,
                    inferred_category_id = EXCLUDED.inferred_category_id,
                    status = EXCLUDED.status,
                    created_at = EXCLUDED.created_at
                `,
                [
                    booking.id,
                    booking.customerId,
                    booking.companyId,
                    booking.origin,
                    booking.destination,
                    booking.date,
                    booking.inferredCategoryId,
                    booking.status,
                    booking.createdAt,
                ]
            );

            await client.query('DELETE FROM booking_goods WHERE booking_id = $1', [booking.id]);

            for (let position = 0; position < booking.goods.length; position++) {
                const good = booking.goods[position]!;
                await client.query(
                    `
                    INSERT INTO booking_goods (
                        booking_id, position, description, value, size, category_id
                    )
                    VALUES ($1, $2, $3, $4, $5, $6)
                    `,
                    [
                        booking.id,
                        position,
                        good.description,
                        good.value ?? null,
                        good.size ?? null,
                        good.categoryId,
                    ]
                );
            }

            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK'); // Rollback the transaction if an error occurs
            throw error;
        } finally {
            client.release();
        }
    }

    async findById(id: string): Promise<Booking | null> {
        const bookingResult = await this.pool.query<BookingRow>(
            `
            SELECT id, customer_id, company_id, origin, destination,
                   date, inferred_category_id, status, created_at
            FROM bookings
            WHERE id = $1
            `,
            [id]
        );

        const row = bookingResult.rows[0];
        if (!row) {
            return null;
        }

        const goods = await this.loadGoodsForBooking(id);
        return mapBookingRow(row, goods);
    }

    async query(filter: BookingQueryFilter): Promise<BookingQueryPage> {
        const isAsc = filter.sortDirection === 'asc';
        const whereSql = `
            WHERE ($1::text IS NULL OR customer_id = $1)
              AND ($2::text IS NULL OR status = $2)
              AND ($3::timestamptz IS NULL OR date >= $3)
              AND ($4::timestamptz IS NULL OR date <= $4)
              AND ($5::timestamptz IS NULL OR created_at >= $5)
              AND ($6::timestamptz IS NULL OR created_at <= $6)
        `;
        const params = [
            filter.customerId ?? null,
            filter.status ?? null,
            filter.dateFrom ?? null,
            filter.dateTo ?? null,
            filter.createdFrom ?? null,
            filter.createdTo ?? null,
        ];

        const countResult = await this.pool.query<{ count: string }>(
            `SELECT COUNT(*)::text AS count FROM bookings ${whereSql}`,
            params
        );
        const totalItems = Number.parseInt(countResult.rows[0]?.count ?? '0', 10);
        const offset = pageOffset(filter.page, filter.pageSize);

        const bookingResult = await this.pool.query<BookingRow>(
            `
            SELECT id, customer_id, company_id, origin, destination,
                   date, inferred_category_id, status, created_at
            FROM bookings
            ${whereSql}
            ORDER BY created_at ${isAsc ? 'ASC' : 'DESC'}, id ${isAsc ? 'ASC' : 'DESC'}
            OFFSET $7
            LIMIT $8
            `,
            [...params, offset, filter.pageSize]
        );

        const items = await this.mapRowsToBookings(bookingResult.rows);
        return buildQueryPage(items, filter.page, filter.pageSize, totalItems);
    }

    private async mapRowsToBookings(rows: BookingRow[]): Promise<Booking[]> {
        if (rows.length === 0) {
            return [];
        }

        const bookingIds = rows.map((row) => row.id);
        const goodsByBookingId = await this.loadGoodsForBookings(bookingIds);
        return rows.map((row) => mapBookingRow(row, goodsByBookingId.get(row.id) ?? []));
    }

    async hasBookingUsingCategory(categoryId: string): Promise<boolean> {
        const result = await this.pool.query<{ found: boolean }>(
            `
            SELECT EXISTS (
                SELECT 1 FROM booking_goods WHERE category_id = $1
            ) AS found
            `,
            [categoryId]
        );
        return result.rows[0]?.found ?? false;
    }

    private async loadGoodsForBooking(bookingId: string): Promise<Good[]> {
        const goodsByBookingId = await this.loadGoodsForBookings([bookingId]);
        return goodsByBookingId.get(bookingId) ?? [];
    }

    private async loadGoodsForBookings(bookingIds: string[]): Promise<Map<string, Good[]>> {
        const result = await this.pool.query<GoodRow>(
            `
            SELECT booking_id, position, description, value, size, category_id
            FROM booking_goods
            WHERE booking_id = ANY($1::text[])
            ORDER BY booking_id, position
            `,
            [bookingIds]
        );

        const goodsByBookingId = new Map<string, Good[]>();
        for (const row of result.rows) {
            const goods = goodsByBookingId.get(row.booking_id) ?? [];
            goods.push(mapGoodRow(row));
            goodsByBookingId.set(row.booking_id, goods);
        }
        return goodsByBookingId;
    }
}

function mapBookingRow(row: BookingRow, goods: Good[]): Booking {
    return {
        id: row.id,
        customerId: row.customer_id,
        companyId: row.company_id,
        origin: row.origin,
        destination: row.destination,
        date: row.date,
        inferredCategoryId: row.inferred_category_id,
        goods,
        status: row.status as BookingStatus,
        createdAt: row.created_at,
    };
}

function mapGoodRow(row: GoodRow): Good {
    return {
        description: row.description,
        value: row.value !== null ? Number(row.value) : undefined,
        size: row.size !== null ? Number(row.size) : undefined,
        categoryId: row.category_id,
    };
}
