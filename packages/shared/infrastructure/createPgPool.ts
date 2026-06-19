import pg from 'pg';

/**
 * Pool de PostgreSQL con `search_path` fijado al schema del servicio (ADR 005).
 * Las consultas en adapters usan nombres de tabla sin prefijo de schema.
 */
export function createPgPool(connectionString: string, schema: string): pg.Pool {
    return new pg.Pool({
        connectionString,
        options: `-c search_path=${schema}`,
    });
}
