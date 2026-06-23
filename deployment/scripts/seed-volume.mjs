/**
 * Seed de datos de carga: reservas + flota GPS para k6/simulador.
 *
 * Uso:
 *   DATABASE_URL=postgres://move:move@localhost:5432/move npm run seed:volume
 *   TELEMETRY_DATABASE_URL=postgres://move:move@localhost:5433/move_telemetry npm run seed:volume
 *   npm run seed:volume -- --bookings 10000 --gps-drivers 50
 *   npm run seed:volume -- --clean
 *
 * Opciones:
 *   --bookings N        Total de reservas (default: 50000)
 *   --customers N       Cantidad de clientes distintos (default: 1000)
 *   --gps-drivers N     Vehículos + traslados in_progress + proyección telemetry (default: 50; 0 = omitir)
 *   --goods-min N       Mínimo de bienes por reserva (default: 1)
 *   --goods-max N       Máximo de bienes por reserva (default: 4)
 *   --f19-percent N     % en REQUIRES_MANUAL_CLASSIFICATION (default: 3)
 *   --batch N           Tamaño de batch INSERT (default: 500)
 *   --prefix ID         Prefijo de ids (default: loadtest)
 *   --clean             Borra datos previos con ese prefijo (+ flota k6-gps-vu-*)
 *   --dry-run           Solo imprime parámetros, no escribe
 */
import pg from 'pg';

const DEFAULT_TELEMETRY_DATABASE_URL = 'postgres://move:move@localhost:5433/move_telemetry';

function parseArgs(argv) {
    const options = {
        bookings: 50_000,
        customers: 1_000,
        gpsDrivers: 50,
        goodsMin: 1,
        goodsMax: 4,
        f19Percent: 3,
        batch: 500,
        prefix: 'loadtest',
        clean: false,
        dryRun: false,
    };

    for (let i = 2; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--clean') {
            options.clean = true;
        } else if (arg === '--dry-run') {
            options.dryRun = true;
        } else if (arg.startsWith('--')) {
            const key = arg.slice(2);
            const value = argv[++i];
            if (value === undefined) {
                throw new Error(`Falta valor para ${arg}`);
            }
            if (key === 'bookings') options.bookings = Number(value);
            else if (key === 'customers') options.customers = Number(value);
            else if (key === 'gps-drivers') options.gpsDrivers = Number(value);
            else if (key === 'goods-min') options.goodsMin = Number(value);
            else if (key === 'goods-max') options.goodsMax = Number(value);
            else if (key === 'f19-percent') options.f19Percent = Number(value);
            else if (key === 'batch') options.batch = Number(value);
            else if (key === 'prefix') options.prefix = value;
            else throw new Error(`Opción desconocida: ${arg}`);
        }
    }

    if (options.bookings < 1) throw new Error('--bookings debe ser >= 1');
    if (options.customers < 1) throw new Error('--customers debe ser >= 1');
    if (options.gpsDrivers < 0) throw new Error('--gps-drivers debe ser >= 0');
    if (options.gpsDrivers > options.bookings) {
        throw new Error('--gps-drivers no puede superar --bookings');
    }
    if (options.goodsMin < 1 || options.goodsMax < options.goodsMin) {
        throw new Error('--goods-min/--goods-max inválidos');
    }
    if (options.f19Percent < 0 || options.f19Percent > 100) {
        throw new Error('--f19-percent debe estar entre 0 y 100');
    }

    return options;
}

function k6GpsDeviceId(vu) {
    return `k6-gps-vu-${vu}`;
}

/** Zona roja fija para benchmarks R3 (coords alineadas con deployment/k6/r3-alerts.js). */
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

function benchRedZoneId(prefix) {
    return `${prefix}-bench-red-zone`;
}

async function seedBenchRedZone(client, telemetryClient, prefix) {
    const zoneId = benchRedZoneId(prefix);
    const now = new Date();

    await client.query(
        `
        INSERT INTO transfers.zones (id, name, type, polygon, created_at, updated_at)
        VALUES ($1, $2, 'red', $3::jsonb, $4, $4)
        ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            type = EXCLUDED.type,
            polygon = EXCLUDED.polygon,
            updated_at = EXCLUDED.updated_at
        `,
        [zoneId, 'Benchmark red zone (k6 R3)', JSON.stringify(BENCH_RED_ZONE_POLYGON), now]
    );

    if (!telemetryClient) {
        console.warn('  bench red zone: transfers.zones OK; telemetry projection omitida (sin TELEMETRY_DATABASE_URL)');
        return;
    }

    await telemetryClient.query(
        `
        INSERT INTO telemetry.projected_zones (zone_id, zone_type, polygon)
        VALUES ($1, 'red', $2::jsonb)
        ON CONFLICT (zone_id) DO UPDATE SET
            zone_type = EXCLUDED.zone_type,
            polygon = EXCLUDED.polygon
        `,
        [zoneId, JSON.stringify(BENCH_RED_ZONE_POLYGON)]
    );

    console.log(`  zona roja benchmark: ${zoneId} (transfers + telemetry projection)`);
}

function pickStatus(index, total, f19Percent, gpsDrivers) {
    if (index < gpsDrivers) {
        return 'READY_FOR_PAYMENT';
    }

    const f19Count = Math.floor((total * f19Percent) / 100);
    if (index < f19Count) {
        return 'REQUIRES_MANUAL_CLASSIFICATION';
    }

    const roll = (index * 17 + 13) % 100;
    if (roll < 82) return 'READY_FOR_PAYMENT';
    if (roll < 90) return 'PENDING_CLASSIFICATION';
    return 'REJECTED';
}

function goodsCount(index, min, max) {
    return min + (index % (max - min + 1));
}

function maskUrl(url) {
    return url.replace(/:[^:@]+@/, ':***@');
}

async function cleanPrefix(client, telemetryClient, prefix, gpsDrivers) {
    const like = `${prefix}-%`;

    await client.query('BEGIN');
    const transfers = await client.query(`DELETE FROM transfers.transfers WHERE id LIKE $1`, [like]);
    const vehicles = await client.query(`DELETE FROM transfers.vehicles WHERE id LIKE $1`, [like]);
    for (let vu = 1; vu <= gpsDrivers; vu++) {
        await client.query(`DELETE FROM transfers.vehicles WHERE gps_device_id = $1`, [
            k6GpsDeviceId(vu),
        ]);
    }
    await client.query(`DELETE FROM core.booking_goods WHERE booking_id LIKE $1`, [like]);
    const bookings = await client.query(`DELETE FROM core.bookings WHERE id LIKE $1`, [like]);
    await client.query('COMMIT');

    console.log(
        `Clean: ${bookings.rowCount} bookings, ${transfers.rowCount} transfers, ${vehicles.rowCount} vehicles (prefijo ${prefix})`
    );

    if (!telemetryClient) {
        return;
    }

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
    const activeTransfers = await telemetryClient.query(
        `DELETE FROM telemetry.projected_active_transfers WHERE transfer_id LIKE $1`,
        [like]
    );
    if (activeTransfers.rowCount > 0) {
        console.log(`Clean telemetry: ${activeTransfers.rowCount} projected_active_transfers`);
    }

    await client.query(`DELETE FROM transfers.zones WHERE id = $1`, [benchRedZoneId(prefix)]);
    if (telemetryClient) {
        await telemetryClient.query(`DELETE FROM telemetry.projected_zones WHERE zone_id = $1`, [
            benchRedZoneId(prefix),
        ]);
    }
}

async function insertBookingsBatch(client, rows) {
    const values = [];
    const params = [];
    let p = 1;

    for (const row of rows) {
        values.push(
            `($${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++}, $${p++})`
        );
        params.push(
            row.id,
            row.customerId,
            row.companyId,
            row.origin,
            row.destination,
            row.date,
            row.inferredCategoryId,
            row.status,
            row.createdAt
        );
    }

    await client.query(
        `
        INSERT INTO core.bookings (
            id, customer_id, company_id, origin, destination,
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

async function seedGpsFleet(client, telemetryClient, options, bookingMeta) {
    const { prefix, gpsDrivers } = options;
    const now = new Date();

    await client.query('BEGIN');

    for (let vu = 1; vu <= gpsDrivers; vu++) {
        const vehicleId = `${prefix}-vehicle-${String(vu).padStart(5, '0')}`;
        const gpsDeviceId = k6GpsDeviceId(vu);

        await client.query(
            `
            INSERT INTO transfers.vehicles (
                id, license_plate, type, capacity, available,
                gps_device_id, custom_characteristics, created_at, updated_at
            )
            VALUES ($1, $2, 'van', 1200, false, $3, '{}', $4, $4)
            ON CONFLICT (id) DO UPDATE SET
                license_plate = EXCLUDED.license_plate,
                gps_device_id = EXCLUDED.gps_device_id,
                available = EXCLUDED.available,
                updated_at = EXCLUDED.updated_at
            `,
            [vehicleId, `${prefix}-plate-${String(vu).padStart(5, '0')}`, gpsDeviceId, now]
        );
    }

    for (let vu = 1; vu <= gpsDrivers; vu++) {
        const index = vu - 1;
        const meta = bookingMeta[index];
        const transferId = `${prefix}-transfer-${String(index).padStart(8, '0')}`;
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
                scheduled_at, origin, destination, goods,
                vehicle_id, driver_id, assigned_at, started_at, completed_at,
                generates_alerts
            )
            VALUES ($1, $2, $3, 'in_progress', $4, $5, $6, $7, $8::jsonb, $9, $10, $5, $5, NULL, true)
            ON CONFLICT (id) DO UPDATE SET
                booking_id = EXCLUDED.booking_id,
                status = EXCLUDED.status,
                vehicle_id = EXCLUDED.vehicle_id,
                driver_id = EXCLUDED.driver_id,
                assigned_at = EXCLUDED.assigned_at,
                started_at = EXCLUDED.started_at,
                generates_alerts = EXCLUDED.generates_alerts,
                goods = EXCLUDED.goods
            `,
            [
                transferId,
                meta.bookingId,
                meta.customerId,
                meta.createdAt,
                now,
                meta.origin,
                meta.destination,
                goods,
                vehicleId,
                driverId,
            ]
        );
    }

    await client.query('COMMIT');

    if (!telemetryClient) {
        console.warn(
            '  telemetry: omitido (sin TELEMETRY_DATABASE_URL). k6 GPS devolverá 403 hasta proyectar dispositivos.'
        );
        return;
    }

    await telemetryClient.query('BEGIN');

    for (let vu = 1; vu <= gpsDrivers; vu++) {
        const index = vu - 1;
        const meta = bookingMeta[index];
        const gpsDeviceId = k6GpsDeviceId(vu);
        const transferId = `${prefix}-transfer-${String(index).padStart(8, '0')}`;
        const vehicleId = `${prefix}-vehicle-${String(vu).padStart(5, '0')}`;

        await telemetryClient.query(
            `
            INSERT INTO telemetry.projected_gps_devices (gps_device_id)
            VALUES ($1)
            ON CONFLICT (gps_device_id) DO NOTHING
            `,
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
                category_ids = EXCLUDED.category_ids,
                generates_alerts = EXCLUDED.generates_alerts
            `,
            [gpsDeviceId, transferId, vehicleId, [meta.categoryId]]
        );
    }

    await telemetryClient.query('COMMIT');
    console.log(`  flota GPS: ${gpsDrivers} vehículos, traslados in_progress y proyección telemetry`);
}

async function connectTelemetryPool(telemetryDatabaseUrl) {
    const pool = new pg.Pool({ connectionString: telemetryDatabaseUrl });
    try {
        const client = await pool.connect();
        client.release();
        return pool;
    } catch (error) {
        await pool.end();
        console.warn(
            `No se pudo conectar a telemetry (${maskUrl(telemetryDatabaseUrl)}): ${error.message}`
        );
        return null;
    }
}

async function main() {
    const options = parseArgs(process.argv);
    const databaseUrl = process.env.DATABASE_URL ?? 'postgres://move:move@localhost:5432/move';
    const telemetryDatabaseUrl =
        process.env.TELEMETRY_DATABASE_URL ?? DEFAULT_TELEMETRY_DATABASE_URL;

    console.log('Seed de datos de carga MOVE (reservas + flota GPS)');
    console.log(
        JSON.stringify(
            {
                databaseUrl: maskUrl(databaseUrl),
                telemetryDatabaseUrl: options.gpsDrivers > 0 ? maskUrl(telemetryDatabaseUrl) : null,
                ...options,
            },
            null,
            2
        )
    );

    if (options.dryRun) {
        return;
    }

    const pool = new pg.Pool({ connectionString: databaseUrl });
    const client = await pool.connect();
    const telemetryPool =
        options.gpsDrivers > 0 ? await connectTelemetryPool(telemetryDatabaseUrl) : null;
    const telemetryClient = telemetryPool ? await telemetryPool.connect() : null;

    try {
        if (options.clean) {
            await cleanPrefix(client, telemetryClient, options.prefix, options.gpsDrivers);
        }

        const started = Date.now();
        let bookingBatch = [];
        let goodsBatch = [];
        const bookingMeta = [];
        const heavyShare = Math.min(5_000, Math.floor(options.bookings * 0.2));

        for (let i = 0; i < options.bookings; i++) {
            const bookingId = `${options.prefix}-booking-${String(i).padStart(8, '0')}`;
            const customerIndex =
                i < heavyShare ? 'heavy' : String(i % options.customers).padStart(6, '0');
            const customerId = `${options.prefix}-customer-${customerIndex}`;

            const status = pickStatus(i, options.bookings, options.f19Percent, options.gpsDrivers);
            const createdAt = new Date(Date.now() - (i % (365 * 24 * 60 * 60 * 1000)));
            const tripDate = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
            const hasCategory = status !== 'REQUIRES_MANUAL_CLASSIFICATION';
            const categoryId = hasCategory ? String((i % 56) + 1) : null;
            const companyId = i % 3 === 0 ? `${options.prefix}-company-${i % 50}` : null;
            const origin = 'Centro';
            const destination = i % 2 === 0 ? 'Aeropuerto' : 'Pocitos';

            bookingBatch.push({
                id: bookingId,
                customerId,
                companyId,
                origin,
                destination,
                date: tripDate,
                inferredCategoryId: categoryId,
                status,
                createdAt,
            });

            const count = goodsCount(i, options.goodsMin, options.goodsMax);
            for (let g = 0; g < count; g++) {
                const goodCategoryId = hasCategory ? String(((i + g) % 56) + 1) : null;
                goodsBatch.push({
                    bookingId,
                    position: g,
                    description: `Bien de prueba ${i}-${g}`,
                    value: 100 + (i % 500),
                    size: 1 + (g % 3),
                    categoryId: goodCategoryId,
                });

                if (g === 0 && i < options.gpsDrivers && goodCategoryId) {
                    bookingMeta.push({
                        bookingId,
                        customerId,
                        createdAt,
                        origin,
                        destination,
                        categoryId: goodCategoryId,
                        description: `Bien de prueba ${i}-${g}`,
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
                if ((i + 1) % (options.batch * 10) === 0) {
                    console.log(`  ${i + 1}/${options.bookings} bookings...`);
                }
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
                throw new Error(
                    `No hay suficientes reservas clasificadas para ${options.gpsDrivers} conductores GPS`
                );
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
                (SELECT COUNT(*)::int FROM core.booking_goods WHERE booking_id LIKE $1) AS goods,
                (SELECT COUNT(*)::int FROM core.bookings
                 WHERE id LIKE $1 AND status = 'REQUIRES_MANUAL_CLASSIFICATION') AS f19_queue,
                (SELECT COUNT(*)::int FROM transfers.vehicles WHERE id LIKE $1) AS vehicles,
                (SELECT COUNT(*)::int FROM transfers.transfers
                 WHERE id LIKE $1 AND status = 'in_progress') AS active_transfers
            `,
            [like]
        );

        const row = counts.rows[0];
        console.log(`Listo en ${elapsed}s`);
        console.log(`  bookings:          ${row.bookings}`);
        console.log(`  goods:             ${row.goods}`);
        console.log(`  F19:               ${row.f19_queue}`);
        console.log(`  vehicles:          ${row.vehicles}`);
        console.log(`  transfers activos: ${row.active_transfers}`);
        console.log('');
        console.log('Datos útiles para k6 / EXPLAIN:');
        console.log(`  cliente con muchas reservas: ${options.prefix}-customer-heavy`);
        console.log(`  ejemplo booking id:          ${options.prefix}-booking-00000000`);
        if (options.gpsDrivers > 0) {
            console.log(`  GPS k6 VU 1 deviceId:          ${k6GpsDeviceId(1)}`);
            console.log(`  ejemplo transfer activo:       ${options.prefix}-transfer-00000000`);
            console.log(`  zona roja benchmark (R3 k6):   ${benchRedZoneId(options.prefix)}`);
            console.log(`  coords dentro zona:            lat=-34.905 lng=-56.165`);
        }
        console.log('');
        console.log('Limpiar:');
        console.log(`  npm run seed:volume -- --prefix ${options.prefix} --clean --bookings 1`);
    } finally {
        if (telemetryClient) {
            telemetryClient.release();
        }
        if (telemetryPool) {
            await telemetryPool.end();
        }
        client.release();
        await pool.end();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
