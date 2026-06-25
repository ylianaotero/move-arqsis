/**
 * Unified benchmark seed for MOVE (R1 + R2 + R3 + R8).
 *
 * By default wipes previous loadtest data, then loads ~50k bookings, top-20 company
 * customers with preregistered goods, GPS fleet, and telemetry projections.
 *
 * Usage:
 *   DATABASE_URL=postgres://move:move@localhost:5432/move \
 *   TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry \
 *     npm run seed
 *
 *   npm run seed -- --bookings 10000 --no-clean
 *   npm run seed -- --dry-run
 */
import pg from 'pg';

const DEFAULT_TELEMETRY_DATABASE_URL = 'postgres://move:move@localhost:5433/move_telemetry';

const PREFIX = 'loadtest';
const TOP_COUNT = 20;
const TOP_WEEKLY_BOOKINGS = 400;
const TOP_01_HISTORICAL = 4_500;
const INFREQUENT_WEEKLY = 8;
const GPS_DRIVERS_DEFAULT = 50;

/** Representative MOVE category ids (from product-categories.csv) for varied seed data. */
const SEED_CATEGORY_IDS = [
    '1',
    '5',
    '12',
    '23',
    '34',
    '45',
    '56',
    '78',
    '99',
    '120',
    '140',
    '166',
    '180',
    '200',
    '215',
];

function pickSeedCategory(index) {
    return SEED_CATEGORY_IDS[Math.abs(index) % SEED_CATEGORY_IDS.length];
}

const GEO = {
    centro: { label: 'Centro', lat: -34.9058944, lng: -56.1913092 },
    pocitos: { label: 'Pocitos', lat: -34.923056, lng: -56.159444 },
    aeropuerto: { label: 'Aeropuerto', lat: -34.838, lng: -56.0308 },
};

const BENCH_RED_ZONE_POLYGON = {
    type: 'Polygon',
    coordinates: [
        [
            [-56.2, -34.91],
            [-56.15, -34.91],
            [-56.15, -34.9],
            [-56.2, -34.9],
            [-56.2, -34.91],
        ],
    ],
};

function parseArgs(argv) {
    const options = {
        bookings: 50_000,
        customers: 1_000,
        gpsDrivers: GPS_DRIVERS_DEFAULT,
        goodsMin: 1,
        goodsMax: 4,
        f19Percent: 3,
        batch: 500,
        prefix: PREFIX,
        clean: true,
        dryRun: false,
    };

    for (let i = 2; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--clean') options.clean = true;
        else if (arg === '--no-clean') options.clean = false;
        else if (arg === '--dry-run') options.dryRun = true;
        else if (arg.startsWith('--')) {
            const key = arg.slice(2);
            const value = argv[++i];
            if (value === undefined) throw new Error(`Missing value for ${arg}`);
            if (key === 'bookings') options.bookings = Number(value);
            else if (key === 'customers') options.customers = Number(value);
            else if (key === 'gps-drivers') options.gpsDrivers = Number(value);
            else if (key === 'goods-min') options.goodsMin = Number(value);
            else if (key === 'goods-max') options.goodsMax = Number(value);
            else if (key === 'f19-percent') options.f19Percent = Number(value);
            else if (key === 'batch') options.batch = Number(value);
            else if (key === 'prefix') options.prefix = value;
            else throw new Error(`Unknown option: ${arg}`);
        }
    }

    if (options.bookings < 1) throw new Error('--bookings must be >= 1');
    if (options.customers < 1) throw new Error('--customers must be >= 1');
    if (options.gpsDrivers < 0) throw new Error('--gps-drivers must be >= 0');
    if (options.gpsDrivers > options.bookings) {
        throw new Error('--gps-drivers cannot exceed --bookings');
    }

    return options;
}

function topCustomerId(prefix, index) {
    return `${prefix}-top-${String(index).padStart(2, '0')}`;
}

function topGoodId(prefix, index, suffix) {
    return `${prefix}-good-top-${String(index).padStart(2, '0')}-${suffix}`;
}

function k6GpsDeviceId(vu) {
    return `k6-gps-vu-${vu}`;
}

function benchRedZoneId(prefix) {
    return `${prefix}-bench-red-zone`;
}

function maskUrl(url) {
    return url.replace(/:[^:@]+@/, ':***@');
}

function goodsCount(index, min, max) {
    return min + (index % (max - min + 1));
}

function routeForIndex(index) {
    if (index % 2 === 0) {
        return { origin: GEO.centro, destination: GEO.aeropuerto };
    }
    return { origin: GEO.centro, destination: GEO.pocitos };
}

function daysAgo(days) {
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function hoursAgo(hours) {
    return new Date(Date.now() - hours * 60 * 60 * 1000);
}

async function wipeBenchmarkData(client, telemetryClient, prefix, gpsDrivers) {
    const like = `${prefix}-%`;

    await client.query('BEGIN');
    await client.query(`DELETE FROM core.booking_goods WHERE booking_id LIKE $1`, [like]);
    await client.query(`DELETE FROM core.bookings WHERE id LIKE $1 OR customer_id LIKE $1`, [like]);
    await client.query(`DELETE FROM core.pre_registered_goods WHERE id LIKE $1 OR user_id LIKE $1`, [
        like,
    ]);
    await client.query(`DELETE FROM transfers.transfers WHERE id LIKE $1`, [like]);
    await client.query(`DELETE FROM transfers.vehicles WHERE id LIKE $1`, [like]);
    for (let vu = 1; vu <= gpsDrivers; vu++) {
        await client.query(`DELETE FROM transfers.vehicles WHERE gps_device_id = $1`, [
            k6GpsDeviceId(vu),
        ]);
    }
    await client.query(`DELETE FROM transfers.zones WHERE id = $1`, [benchRedZoneId(prefix)]);
    await client.query('COMMIT');

    if (!telemetryClient) return;

    for (let vu = 1; vu <= gpsDrivers; vu++) {
        const gpsDeviceId = k6GpsDeviceId(vu);
        await telemetryClient.query(
            `DELETE FROM telemetry.projected_active_transfers WHERE gps_device_id = $1`,
            [gpsDeviceId]
        );
        await telemetryClient.query(
            `DELETE FROM telemetry.projected_gps_devices WHERE gps_device_id = $1`,
            [gpsDeviceId]
        );
    }
    await telemetryClient.query(`DELETE FROM telemetry.projected_active_transfers WHERE transfer_id LIKE $1`, [
        like,
    ]);
    await telemetryClient.query(`DELETE FROM telemetry.projected_zones WHERE zone_id = $1`, [
        benchRedZoneId(prefix),
    ]);
}

async function insertPreRegisteredGoods(client, prefix, now) {
    const rows = [];

    for (let i = 1; i <= TOP_COUNT; i++) {
        const userId = topCustomerId(prefix, i);
        rows.push({
            id: topGoodId(prefix, i, 'a'),
            userId,
            description: `Monitor corporativo ${i}`,
            categoryId: pickSeedCategory(i),
            value: 500,
            size: 2,
        });
        rows.push({
            id: topGoodId(prefix, i, 'b'),
            userId,
            description: `Silla oficina ${i}`,
            categoryId: pickSeedCategory(i + TOP_COUNT),
            value: 120,
            size: 3,
        });
    }

    rows.push({
        id: `${prefix}-good-infrequent-a`,
        userId: `${prefix}-company-infrequent`,
        description: 'Caja miscelanea',
        categoryId: pickSeedCategory(99),
        value: 80,
        size: 1,
    });

    for (const row of rows) {
        await client.query(
            `
            INSERT INTO core.pre_registered_goods (
                id, user_id, description, category_id, value, size,
                origin, destination, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
            ON CONFLICT (id) DO UPDATE SET
                user_id = EXCLUDED.user_id,
                description = EXCLUDED.description,
                category_id = EXCLUDED.category_id,
                value = EXCLUDED.value,
                size = EXCLUDED.size,
                updated_at = EXCLUDED.updated_at
            `,
            [
                row.id,
                row.userId,
                row.description,
                row.categoryId,
                row.value,
                row.size,
                GEO.centro.label,
                GEO.pocitos.label,
                now,
            ]
        );
    }
}

async function insertBookingsBatch(client, rows) {
    const values = [];
    const params = [];
    let p = 1;

    for (const row of rows) {
        values.push(
            `($${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++})`
        );
        params.push(
            row.id,
            row.customerId,
            row.origin.label,
            row.origin.lat,
            row.origin.lng,
            row.destination.label,
            row.destination.lat,
            row.destination.lng,
            row.date,
            row.inferredCategoryId,
            row.status,
            row.createdAt
        );
    }

    await client.query(
        `
        INSERT INTO core.bookings (
            id, customer_id,
            origin_label, origin_latitude, origin_longitude,
            destination_label, destination_latitude, destination_longitude,
            date, inferred_category_id, status, created_at
        )
        VALUES ${values.join(', ')}
        ON CONFLICT (id) DO NOTHING
        `,
        params
    );
}

async function insertGoodsBatch(client, rows) {
    const values = [];
    const params = [];
    let p = 1;

    for (const row of rows) {
        values.push(`($${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++})`);
        params.push(
            row.bookingId,
            row.position,
            row.description,
            row.value,
            row.size,
            row.categoryId
        );
    }

    await client.query(
        `
        INSERT INTO core.booking_goods (
            booking_id, position, description, value, size, category_id
        )
        VALUES ${values.join(', ')}
        ON CONFLICT (booking_id, position) DO NOTHING
        `,
        params
    );
}

function buildBookingPlan(options) {
    const plan = [];
    let seq = 0;
    const budget = options.bookings;

    const push = (spec) => {
        if (plan.length >= budget) return;
        plan.push({
            id: `${options.prefix}-booking-${String(seq).padStart(8, '0')}`,
            seq,
            ...spec,
        });
        seq += 1;
    };

    const gpsCount = Math.min(options.gpsDrivers, budget);
    const remainingAfterGps = Math.max(0, budget - gpsCount);
    const weeklyPerTop = Math.min(
        TOP_WEEKLY_BOOKINGS,
        Math.max(5, Math.floor(remainingAfterGps / (TOP_COUNT + 2)))
    );
    const historicalTop01 = Math.min(
        TOP_01_HISTORICAL,
        Math.max(0, Math.floor(remainingAfterGps * 0.1))
    );
    const f19Target = Math.floor((budget * options.f19Percent) / 100);

    for (let vu = 0; vu < gpsCount; vu++) {
        push({
            customerId: topCustomerId(options.prefix, (vu % TOP_COUNT) + 1),
            status: 'READY_FOR_PAYMENT',
            createdAt: hoursAgo(2 + (vu % 24)),
            route: routeForIndex(vu),
            categoryId: pickSeedCategory(vu),
            forGps: true,
        });
    }

    for (let i = 1; i <= TOP_COUNT; i++) {
        for (let w = 0; w < weeklyPerTop; w++) {
            push({
                customerId: topCustomerId(options.prefix, i),
                status: 'READY_FOR_PAYMENT',
                createdAt: hoursAgo(1 + (w % (7 * 24))),
                route: routeForIndex(w + i),
                categoryId: pickSeedCategory(w + i),
            });
        }
    }

    for (let h = 0; h < historicalTop01; h++) {
        push({
            customerId: topCustomerId(options.prefix, 1),
            status: 'READY_FOR_PAYMENT',
            createdAt: daysAgo(30 + (h % 300)),
            route: routeForIndex(h),
            categoryId: pickSeedCategory(h + 1),
        });
    }

    for (let w = 0; w < INFREQUENT_WEEKLY; w++) {
        push({
            customerId: `${options.prefix}-company-infrequent`,
            status: 'READY_FOR_PAYMENT',
            createdAt: hoursAgo(6 + w * 12),
            route: routeForIndex(w),
            categoryId: pickSeedCategory(w + 50),
        });
    }

    while (plan.filter((b) => b.status === 'REQUIRES_MANUAL_CLASSIFICATION').length < f19Target) {
        const index = plan.length;
        push({
            customerId: `${options.prefix}-customer-${String(index % options.customers).padStart(6, '0')}`,
            status: 'REQUIRES_MANUAL_CLASSIFICATION',
            createdAt: daysAgo(10 + (index % 60)),
            route: routeForIndex(index),
            categoryId: null,
        });
        if (plan.length >= budget) break;
    }

    while (plan.length < budget) {
        const index = plan.length;
        const roll = (index * 17 + 13) % 100;
        let status = 'READY_FOR_PAYMENT';
        if (roll >= 82 && roll < 90) status = 'PENDING_CLASSIFICATION';
        else if (roll >= 90) status = 'REJECTED';

        push({
            customerId: `${options.prefix}-customer-${String(index % options.customers).padStart(6, '0')}`,
            status,
            createdAt: daysAgo(15 + (index % 365)),
            route: routeForIndex(index),
            categoryId: status === 'REQUIRES_MANUAL_CLASSIFICATION' ? null : pickSeedCategory(index),
        });
    }

    return plan;
}

async function seedGpsFleet(client, telemetryClient, options, bookingMeta) {
    const { prefix, gpsDrivers } = options;
    const now = new Date();

    await client.query('BEGIN');

    for (let vu = 1; vu <= gpsDrivers; vu++) {
        const vehicleId = `${prefix}-vehicle-${String(vu).padStart(5, '0')}`;
        await client.query(
            `
            INSERT INTO transfers.vehicles (
                id, license_plate, type, capacity, available,
                gps_device_id, custom_characteristics, created_at, updated_at
            )
            VALUES ($1, $2, 'van', 1200, false, $3, '{}', $4, $4)
            ON CONFLICT (id) DO UPDATE SET
                gps_device_id = EXCLUDED.gps_device_id,
                available = EXCLUDED.available,
                updated_at = EXCLUDED.updated_at
            `,
            [vehicleId, `${prefix}-plate-${String(vu).padStart(5, '0')}`, k6GpsDeviceId(vu), now]
        );
    }

    for (let vu = 1; vu <= gpsDrivers; vu++) {
        const meta = bookingMeta[vu - 1];
        const transferId = `${prefix}-transfer-${String(vu - 1).padStart(8, '0')}`;
        const vehicleId = `${prefix}-vehicle-${String(vu).padStart(5, '0')}`;
        const driverId = `${prefix}-driver-${String(vu).padStart(5, '0')}`;
        const goods = JSON.stringify([
            {
                description: meta.description,
                size: meta.size,
                categoryId: meta.categoryId,
            },
        ]);

        await client.query(
            `
            INSERT INTO transfers.transfers (
                id, booking_id, customer_id, status, created_at,
                scheduled_at, origin, destination,
                origin_latitude, origin_longitude,
                destination_latitude, destination_longitude,
                goods, vehicle_id, driver_id, assigned_at, started_at,
                completed_at, generates_alerts
            )
            VALUES (
                $1, $2, $3, 'in_progress', $4, $5,
                $6, $7, $8, $9, $10, $11, $12::jsonb,
                $13, $14, $5, $5, NULL, true
            )
            ON CONFLICT (id) DO UPDATE SET
                booking_id = EXCLUDED.booking_id,
                status = EXCLUDED.status,
                vehicle_id = EXCLUDED.vehicle_id,
                driver_id = EXCLUDED.driver_id,
                goods = EXCLUDED.goods
            `,
            [
                transferId,
                meta.bookingId,
                meta.customerId,
                meta.createdAt,
                now,
                meta.route.origin.label,
                meta.route.destination.label,
                meta.route.origin.lat,
                meta.route.origin.lng,
                meta.route.destination.lat,
                meta.route.destination.lng,
                goods,
                vehicleId,
                driverId,
            ]
        );
    }

    await client.query('COMMIT');

    if (!telemetryClient) {
        console.warn('  telemetry: skipped (no TELEMETRY_DATABASE_URL)');
        return;
    }

    await telemetryClient.query('BEGIN');

    for (let vu = 1; vu <= gpsDrivers; vu++) {
        const meta = bookingMeta[vu - 1];
        const gpsDeviceId = k6GpsDeviceId(vu);
        const transferId = `${prefix}-transfer-${String(vu - 1).padStart(8, '0')}`;
        const vehicleId = `${prefix}-vehicle-${String(vu).padStart(5, '0')}`;

        await telemetryClient.query(
            `INSERT INTO telemetry.projected_gps_devices (gps_device_id) VALUES ($1) ON CONFLICT DO NOTHING`,
            [gpsDeviceId]
        );
        await telemetryClient.query(
            `
            INSERT INTO telemetry.projected_active_transfers (
                gps_device_id, transfer_id, vehicle_id, category_ids, generates_alerts
            )
            VALUES ($1, $2, $3, $4, true)
            ON CONFLICT (gps_device_id) DO UPDATE SET
                transfer_id = EXCLUDED.transfer_id,
                vehicle_id = EXCLUDED.vehicle_id,
                category_ids = EXCLUDED.category_ids
            `,
            [gpsDeviceId, transferId, vehicleId, [meta.categoryId]]
        );
    }

    await telemetryClient.query('COMMIT');
}

async function seedBenchRedZone(client, telemetryClient, prefix) {
    const zoneId = benchRedZoneId(prefix);
    const now = new Date();

    await client.query(
        `
        INSERT INTO transfers.zones (id, name, type, polygon, created_at, updated_at)
        VALUES ($1, $2, 'red', $3::jsonb, $4, $4)
        ON CONFLICT (id) DO UPDATE SET polygon = EXCLUDED.polygon, updated_at = EXCLUDED.updated_at
        `,
        [zoneId, 'Benchmark red zone', JSON.stringify(BENCH_RED_ZONE_POLYGON), now]
    );

    if (telemetryClient) {
        await telemetryClient.query(
            `
            INSERT INTO telemetry.projected_zones (zone_id, zone_type, polygon)
            VALUES ($1, 'red', $2::jsonb)
            ON CONFLICT (zone_id) DO UPDATE SET polygon = EXCLUDED.polygon
            `,
            [zoneId, JSON.stringify(BENCH_RED_ZONE_POLYGON)]
        );
    }
}

async function connectTelemetryPool(telemetryDatabaseUrl) {
    const pool = new pg.Pool({ connectionString: telemetryDatabaseUrl });
    try {
        const client = await pool.connect();
        client.release();
        return pool;
    } catch (error) {
        await pool.end();
        console.warn(`Telemetry unavailable (${maskUrl(telemetryDatabaseUrl)}): ${error.message}`);
        return null;
    }
}

async function main() {
    const options = parseArgs(process.argv);
    const databaseUrl = process.env.DATABASE_URL ?? 'postgres://move:move@localhost:5432/move';
    const telemetryDatabaseUrl =
        process.env.TELEMETRY_DATABASE_URL ?? DEFAULT_TELEMETRY_DATABASE_URL;

    console.log('MOVE unified benchmark seed');
    console.log(JSON.stringify({ databaseUrl: maskUrl(databaseUrl), ...options }, null, 2));

    if (options.dryRun) return;

    const pool = new pg.Pool({ connectionString: databaseUrl });
    const client = await pool.connect();
    const telemetryPool =
        options.gpsDrivers > 0 ? await connectTelemetryPool(telemetryDatabaseUrl) : null;
    const telemetryClient = telemetryPool ? await telemetryPool.connect() : null;

    try {
        if (options.clean) {
            console.log('Wiping previous benchmark data...');
            await wipeBenchmarkData(client, telemetryClient, options.prefix, options.gpsDrivers);
        }

        const now = new Date();
        const started = Date.now();
        const plan = buildBookingPlan(options);

        console.log('Seeding preregistered goods (R1 top-20 + infrequent)...');
        await insertPreRegisteredGoods(client, options.prefix, now);

        let bookingBatch = [];
        let goodsBatch = [];
        const bookingMeta = [];

        for (const item of plan) {
            const tripDate = new Date(item.createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
            const hasCategory = item.status !== 'REQUIRES_MANUAL_CLASSIFICATION';

            bookingBatch.push({
                id: item.id,
                customerId: item.customerId,
                origin: item.route.origin,
                destination: item.route.destination,
                date: tripDate,
                inferredCategoryId: hasCategory ? item.categoryId : null,
                status: item.status,
                createdAt: item.createdAt,
            });

            const count = goodsCount(item.seq, options.goodsMin, options.goodsMax);
            for (let g = 0; g < count; g++) {
                const goodCategoryId = hasCategory ? pickSeedCategory(item.seq + g) : null;
                goodsBatch.push({
                    bookingId: item.id,
                    position: g,
                    description: `Benchmark good ${item.seq}-${g}`,
                    value: 100 + (item.seq % 500),
                    size: 1 + (g % 3),
                    categoryId: goodCategoryId,
                });

                if (item.forGps && g === 0 && goodCategoryId) {
                    bookingMeta.push({
                        bookingId: item.id,
                        customerId: item.customerId,
                        createdAt: item.createdAt,
                        route: item.route,
                        categoryId: goodCategoryId,
                        description: `Benchmark good ${item.seq}-${g}`,
                        size: 1 + (g % 3),
                    });
                }
            }

            if (bookingBatch.length >= options.batch) {
                await client.query('BEGIN');
                await insertBookingsBatch(client, bookingBatch);
                await insertGoodsBatch(client, goodsBatch);
                await client.query('COMMIT');
                bookingBatch = [];
                goodsBatch = [];
            }
        }

        if (bookingBatch.length > 0) {
            await client.query('BEGIN');
            await insertBookingsBatch(client, bookingBatch);
            await insertGoodsBatch(client, goodsBatch);
            await client.query('COMMIT');
        }

        if (options.gpsDrivers > 0) {
            if (bookingMeta.length < options.gpsDrivers) {
                throw new Error(`Not enough GPS bookings (need ${options.gpsDrivers})`);
            }
            await seedGpsFleet(client, telemetryClient, options, bookingMeta);
            await seedBenchRedZone(client, telemetryClient, options.prefix);
        }

        const elapsed = ((Date.now() - started) / 1000).toFixed(1);
        const like = `${options.prefix}-%`;
        const counts = await client.query(
            `
            SELECT
                (SELECT COUNT(*)::int FROM core.bookings WHERE id LIKE $1) AS bookings,
                (SELECT COUNT(*)::int FROM core.pre_registered_goods WHERE id LIKE $1) AS preregistered,
                (SELECT COUNT(*)::int FROM core.bookings
                 WHERE customer_id = $2 AND created_at >= NOW() - INTERVAL '7 days') AS top01_weekly
            `,
            [like, topCustomerId(options.prefix, 1)]
        );
        const row = counts.rows[0];

        console.log(`Done in ${elapsed}s`);
        console.log(`  bookings:           ${row.bookings}`);
        console.log(`  preregistered goods:  ${row.preregistered}`);
        console.log(`  top-01 weekly:      ${row.top01_weekly}`);
        console.log('');
        console.log('k6 / manual test ids:');
        console.log(`  R2 list customer:   ${topCustomerId(options.prefix, 1)}`);
        console.log(`  R1 frequent:        ${topCustomerId(options.prefix, 1)} … ${topCustomerId(options.prefix, TOP_COUNT)}`);
        console.log(`  R1 infrequent:      ${options.prefix}-company-infrequent`);
        console.log(`  sample booking id:  ${options.prefix}-booking-00000000`);
        console.log(`  frequent good id:   ${topGoodId(options.prefix, 1, 'a')}`);
        console.log('');
        console.log('Run benchmarks: npm run bench:k6');
    } finally {
        if (telemetryClient) telemetryClient.release();
        if (telemetryPool) await telemetryPool.end();
        client.release();
        await pool.end();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
