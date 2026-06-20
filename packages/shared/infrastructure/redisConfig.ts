export const DEFAULT_REDIS_CACHE_TTL_SECONDS = 3600;

export function resolveRedisUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
    const url = env.REDIS_URL?.trim();
    return url && url.length > 0 ? url : undefined;
}

export function resolveRedisCacheTtlSeconds(
    env: NodeJS.ProcessEnv = process.env
): number {
    const raw = env.REDIS_CACHE_TTL_SECONDS;
    if (raw === undefined || raw.trim() === '') {
        return DEFAULT_REDIS_CACHE_TTL_SECONDS;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isInteger(parsed) || parsed < 1) {
        return DEFAULT_REDIS_CACHE_TTL_SECONDS;
    }
    return parsed;
}
