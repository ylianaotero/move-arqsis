import pg from 'pg';

import { resolvePgPoolOptions } from './pgPoolConfig';

/**
 * Pool de PostgreSQL con `search_path` fijado al schema del servicio (ADR 005).
 * Las consultas en adapters usan nombres de tabla sin prefijo de schema.
 *
 * Bulkhead entre servicios: cada proceso define su propio `PG_POOL_MAX` (ADR 002).
 */
export function createPgPool(
    connectionString: string,
    schema: string,
    env: NodeJS.ProcessEnv = process.env
): pg.Pool {
    const poolOptions = resolvePgPoolOptions(env);

    return new pg.Pool({
        connectionString,
        options: `-c search_path=${schema}`,
        max: poolOptions.max,
        idleTimeoutMillis: poolOptions.idleTimeoutMillis,
        connectionTimeoutMillis: poolOptions.connectionTimeoutMillis,
    });
}
