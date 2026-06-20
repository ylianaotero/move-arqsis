/**
 * Seed de volumen para pruebas R2 (EXPLAIN, k6, listados F7/F19).
 *
 * Uso:
 *   DATABASE_URL=postgres://move:move@localhost:5432/move node deployment/scripts/seed-volume.mjs
 *   DATABASE_URL=... node deployment/scripts/seed-volume.mjs --bookings 100000 --customers 2000
 *   DATABASE_URL=... node deployment/scripts/seed-volume.mjs --clean
 *
 * Opciones:
 *   --bookings N        Total de reservas (default: 50000)
 *   --customers N       Cantidad de clientes distintos (default: 1000)
 *   --goods-min N       Mínimo de bienes por reserva (default: 1)
 *   --goods-max N       Máximo de bienes por reserva (default: 4)
 *   --f19-percent N     % en REQUIRES_MANUAL_CLASSIFICATION (default: 3)
 *   --batch N           Tamaño de batch INSERT (default: 500)
 *   --prefix ID         Prefijo de ids (default: loadtest)
 *   --clean             Borra datos previos con ese prefijo
 *   --dry-run           Solo imprime parámetros, no escribe
 */
import pg from 'pg';

function parseArgs(argv) {
    const options = {
        bookings: 50_000,
        customers: 1_000,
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
    if (options.goodsMin < 1 || options.goodsMax < options.goodsMin) {
        throw new Error('--goods-min/--goods-max inválidos');
    }
    if (options.f19Percent < 0 || options.f19Percent > 100) {
        throw new Error('--f19-percent debe estar entre 0 y 100');
    }

    return options;
}

function pickStatus(index, total, f19Percent) {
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

async function cleanPrefix(client, prefix) {
    const like = `${prefix}-%`;
    await client.query('BEGIN');
    await client.query(`DELETE FROM core.booking_goods WHERE booking_id LIKE $1`, [like]);
    const bookings = await client.query(`DELETE FROM core.bookings WHERE id LIKE $1`, [like]);
    await client.query('COMMIT');
    console.log(`Clean: ${bookings.rowCount} bookings borradas (prefijo ${prefix})`);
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

async function main() {
    const options = parseArgs(process.argv);
    const databaseUrl = process.env.DATABASE_URL ?? 'postgres://move:move@localhost:5432/move';

    console.log('Seed de volumen MOVE');
    console.log(
        JSON.stringify(
            { databaseUrl: databaseUrl.replace(/:[^:@]+@/, ':***@'), ...options },
            null,
            2
        )
    );

    if (options.dryRun) {
        return;
    }

    const pool = new pg.Pool({ connectionString: databaseUrl });
    const client = await pool.connect();

    try {
        if (options.clean) {
            await cleanPrefix(client, options.prefix);
        }

        const started = Date.now();
        let bookingBatch = [];
        let goodsBatch = [];
        const heavyShare = Math.min(5_000, Math.floor(options.bookings * 0.2));

        for (let i = 0; i < options.bookings; i++) {
            const bookingId = `${options.prefix}-booking-${String(i).padStart(8, '0')}`;
            const customerIndex =
                i < heavyShare ? 'heavy' : String(i % options.customers).padStart(6, '0');
            const customerId = `${options.prefix}-customer-${customerIndex}`;

            const status = pickStatus(i, options.bookings, options.f19Percent);
            const createdAt = new Date(Date.now() - (i % (365 * 24 * 60 * 60 * 1000)));
            const tripDate = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
            const hasCategory = status !== 'REQUIRES_MANUAL_CLASSIFICATION';
            const categoryId = hasCategory ? String((i % 56) + 1) : null;
            const companyId = i % 3 === 0 ? `${options.prefix}-company-${i % 50}` : null;

            bookingBatch.push({
                id: bookingId,
                customerId,
                companyId,
                origin: 'Centro',
                destination: i % 2 === 0 ? 'Aeropuerto' : 'Pocitos',
                date: tripDate,
                inferredCategoryId: categoryId,
                status,
                createdAt,
            });

            const count = goodsCount(i, options.goodsMin, options.goodsMax);
            for (let g = 0; g < count; g++) {
                goodsBatch.push({
                    bookingId,
                    position: g,
                    description: `Bien de prueba ${i}-${g}`,
                    value: 100 + (i % 500),
                    size: 1 + (g % 3),
                    categoryId: hasCategory ? String(((i + g) % 56) + 1) : null,
                });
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

        const elapsed = ((Date.now() - started) / 1000).toFixed(1);
        const like = `${options.prefix}-%`;
        const counts = await client.query(
            `
            SELECT
                (SELECT COUNT(*)::int FROM core.bookings WHERE id LIKE $1) AS bookings,
                (SELECT COUNT(*)::int FROM core.booking_goods WHERE booking_id LIKE $1) AS goods,
                (SELECT COUNT(*)::int FROM core.bookings
                 WHERE id LIKE $1 AND status = 'REQUIRES_MANUAL_CLASSIFICATION') AS f19_queue
            `,
            [like]
        );

        const row = counts.rows[0];
        console.log(`Listo en ${elapsed}s`);
        console.log(`  bookings: ${row.bookings}`);
        console.log(`  goods:    ${row.goods}`);
        console.log(`  F19:      ${row.f19_queue}`);
        console.log('');
        console.log('Clientes útiles para k6 / EXPLAIN:');
        console.log(`  cliente con muchas reservas: ${options.prefix}-customer-heavy`);
        console.log(`  ejemplo booking id:          ${options.prefix}-booking-00000000`);
        console.log('');
        console.log('Limpiar:');
        console.log(
            `  npm run seed:volume -- --prefix ${options.prefix} --clean --bookings 1`
        );
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
