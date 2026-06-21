export const DEFAULT_PG_POOL_MAX = 10;
export const DEFAULT_PG_POOL_IDLE_TIMEOUT_MS = 30_000;
export const DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS = 5_000;

export interface PgPoolOptions {
    max: number;
    idleTimeoutMillis: number;
    connectionTimeoutMillis: number;
}

export function resolvePgPoolOptions(env: NodeJS.ProcessEnv = process.env): PgPoolOptions {
    return {
        max: readPositiveInt(env.PG_POOL_MAX, DEFAULT_PG_POOL_MAX),
        idleTimeoutMillis: readPositiveInt(
            env.PG_POOL_IDLE_TIMEOUT_MS,
            DEFAULT_PG_POOL_IDLE_TIMEOUT_MS
        ),
        connectionTimeoutMillis: readPositiveInt(
            env.PG_POOL_CONNECTION_TIMEOUT_MS,
            DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS
        ),
    };
}

function readPositiveInt(raw: string | undefined, fallback: number): number {
    if (raw === undefined || raw.trim() === '') {
        return fallback;
    }

    const parsed = Number.parseInt(raw, 10);
    if (!Number.isInteger(parsed) || parsed < 1) {
        return fallback;
    }

    return parsed;
}
