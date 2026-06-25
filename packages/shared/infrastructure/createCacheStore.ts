import type { CacheStore } from '../application/CacheStore';

import { RedisCacheStore } from './RedisCacheStore';
import { resolveRedisCacheTtlSeconds, resolveRedisUrl } from './redisConfig';

/**
 * Connects to Redis when `REDIS_URL` is set; otherwise returns `undefined`
 */
export async function createOptionalCacheStore(
    env: NodeJS.ProcessEnv = process.env
): Promise<CacheStore | undefined> {
    const url = resolveRedisUrl(env);
    if (!url) {
        return undefined;
    }

    const store = new RedisCacheStore(url, resolveRedisCacheTtlSeconds(env));
    try {
        await store.connect();
        return store;
    } catch (error) {
        console.warn('Redis unavailable — catalog cache disabled', error);
        await store.disconnect().catch(() => {});
        return undefined;
    }
}
