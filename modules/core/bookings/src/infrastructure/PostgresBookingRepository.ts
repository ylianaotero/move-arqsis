import type pg from 'pg';

import type { GeoLocation } from '@move/shared/domain';

import type { BookingQueryFilter, BookingQueryPage, BookingRepository } from '../application/ports/BookingRepository';
import type { BookingListItem } from '../application/ports/BookingListItem';
import { buildQueryPage, pageOffset } from '@move/shared/application';
import { BookingStatus, type Booking } from '../domain/Booking';
import type { Good } from '../domain/Good';

interface BookingDetailRow {
    id: string;
    customer_id: string;
    company_id: string | null;
    origin_label: string | null;
    origin_latitude: number;
    origin_longitude: number;
    destination_label: string | null;
    destination_latitude: number;
    destination_longitude: number;
    date: Date;
    inferred_category_id: string | null;
    status: string;
    cost: string | null;
    created_at: Date;
}

interface BookingListRow {
    id: string;
    customer_id: string;
    company_id: string | null;
    origin_label: string | null;
    origin_latitude: number;
    origin_longitude: number;
    destination_label: string | null;
    destination_latitude: number;
    destination_longitude: number;
    date: Date;
    inferred_category_id: string | null;
    status: string;
    cost: string | null;
    created_at: Date;
    goods_count: number;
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

    async save(booking: Booking): Promise<void> {
        const client = await this.pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(
                `
                INSERT INTO bookings (
                    id, customer_id, company_id,
                    origin_label, origin_latitude, origin_longitude,
                    destination_label, destination_latitude, destination_longitude,
                    date, inferred_category_id, status, cost, created_at
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
                ON CONFLICT (id) DO UPDATE SET
                    customer_id = EXCLUDED.customer_id,
                    company_id = EXCLUDED.company_id,
                    origin_label = EXCLUDED.origin_label,
                    origin_latitude = EXCLUDED.origin_latitude,
                    origin_longitude = EXCLUDED.origin_longitude,
                    destination_label = EXCLUDED.destination_label,
                    destination_latitude = EXCLUDED.destination_latitude,
                    destination_longitude = EXCLUDED.destination_longitude,
                    date = EXCLUDED.date,
                    inferred_category_id = EXCLUDED.inferred_category_id,
                    status = EXCLUDED.status,
                    cost = EXCLUDED.cost,
                    created_at = EXCLUDED.created_at
                `,
                [
                    booking.id,
                    booking.customerId,
                    booking.companyId,
                    booking.origin.label ?? null,
                    booking.origin.latitude,
                    booking.origin.longitude,
                    booking.destination.label ?? null,
                    booking.destination.latitude,
                    booking.destination.longitude,
                    booking.date,
                    booking.inferredCategoryId,
                    booking.status,
                    booking.cost,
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
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async findById(id: string): Promise<Booking | null> {
        const bookingResult = await this.pool.query<BookingDetailRow>(
            `
            SELECT id, customer_id, company_id,
                   origin_label, origin_latitude, origin_longitude,
                   destination_label, destination_latitude, destination_longitude,
                   date, inferred_category_id, status, cost, created_at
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
            WHERE ($1::text IS NULL OR b.customer_id = $1)
              AND ($2::text IS NULL OR b.status = $2)
              AND ($3::timestamptz IS NULL OR b.date >= $3)
              AND ($4::timestamptz IS NULL OR b.date <= $4)
              AND ($5::timestamptz IS NULL OR b.created_at >= $5)
              AND ($6::timestamptz IS NULL OR b.created_at <= $6)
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
            `SELECT COUNT(*)::text AS count FROM bookings b ${whereSql}`,
            params
        );
        const totalItems = Number.parseInt(countResult.rows[0]?.count ?? '0', 10);
        const offset = pageOffset(filter.page, filter.pageSize);

        const bookingResult = await this.pool.query<BookingListRow>(
            `
            SELECT b.id, b.customer_id, b.company_id,
                   b.origin_label, b.origin_latitude, b.origin_longitude,
                   b.destination_label, b.destination_latitude, b.destination_longitude,
                   b.date, b.inferred_category_id, b.status, b.cost, b.created_at,
                   (
                       SELECT COUNT(*)::int
                       FROM booking_goods bg
                       WHERE bg.booking_id = b.id
                   ) AS goods_count
            FROM bookings b
            ${whereSql}
            ORDER BY b.created_at ${isAsc ? 'ASC' : 'DESC'}, b.id ${isAsc ? 'ASC' : 'DESC'}
            OFFSET $7
            LIMIT $8
            `,
            [...params, offset, filter.pageSize]
        );

        const items = bookingResult.rows.map(mapBookingListItemRow);
        return buildQueryPage(items, filter.page, filter.pageSize, totalItems);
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

function mapGeoLocation(
    label: string | null,
    latitude: number,
    longitude: number
): GeoLocation {
    return {
        ...(label ? { label } : {}),
        latitude,
        longitude,
    };
}

function mapBookingRow(row: BookingDetailRow, goods: Good[]): Booking {
    return {
        id: row.id,
        customerId: row.customer_id,
        companyId: row.company_id,
        origin: mapGeoLocation(row.origin_label, row.origin_latitude, row.origin_longitude),
        destination: mapGeoLocation(
            row.destination_label,
            row.destination_latitude,
            row.destination_longitude
        ),
        date: row.date,
        inferredCategoryId: row.inferred_category_id,
        goods,
        status: row.status as BookingStatus,
        cost: row.cost !== null ? Number(row.cost) : null,
        createdAt: row.created_at,
    };
}

function mapBookingListItemRow(row: BookingListRow): BookingListItem {
    return {
        id: row.id,
        customerId: row.customer_id,
        companyId: row.company_id,
        origin: mapGeoLocation(row.origin_label, row.origin_latitude, row.origin_longitude),
        destination: mapGeoLocation(
            row.destination_label,
            row.destination_latitude,
            row.destination_longitude
        ),
        date: row.date,
        inferredCategoryId: row.inferred_category_id,
        status: row.status as BookingStatus,
        cost: row.cost !== null ? Number(row.cost) : null,
        createdAt: row.created_at,
        goodsCount: row.goods_count,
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
