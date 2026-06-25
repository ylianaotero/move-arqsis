import pg from 'pg';
import { readdir, readFile } from 'fs/promises';
import path from 'path';

const MIGRATIONS_DIR = process.env.MIGRATIONS_DIR || path.join(__dirname, '..', 'migrations');

async function ensureMigrationsTable(client: pg.Client): Promise<void> {
    await client.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
            id SERIAL PRIMARY KEY,
            filename VARCHAR(255) NOT NULL UNIQUE,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
}

async function appliedFilenames(client: pg.Client): Promise<Set<string>> {
    const result = await client.query<{ filename: string }>(
        'SELECT filename FROM public.schema_migrations ORDER BY id'
    );
    return new Set(result.rows.map((row) => row.filename));
}

async function listMigrationFiles(): Promise<string[]> {
    try {
        const entries = await readdir(MIGRATIONS_DIR);
        return entries.filter((name) => name.endsWith('.sql')).sort();
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return [];
        }
        throw error;
    }
}

async function main(): Promise<void> {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        throw new Error('DATABASE_URL is required');
    }

    const client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();

    try {
        await ensureMigrationsTable(client);
        const applied = await appliedFilenames(client);
        const files = await listMigrationFiles();

        if (files.length === 0) {
            console.log('No SQL migration files found; schema_migrations table is ready.');
            return;
        }

        for (const filename of files) {
            if (applied.has(filename)) {
                console.log(`skip ${filename}`);
                continue;
            }

            const sql = await readFile(path.join(MIGRATIONS_DIR, filename), 'utf8');
            console.log(`apply ${filename}`);
            await client.query('BEGIN');
            try {
                await client.query(sql);
                await client.query('INSERT INTO public.schema_migrations (filename) VALUES ($1)', [
                    filename,
                ]);
                await client.query('COMMIT');
            } catch (error) {
                await client.query('ROLLBACK');
                throw error;
            }
        }

        console.log('Migrations complete.');
    } finally {
        await client.end();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
