import { describe, expect, it } from 'vitest';

import {
    DEFAULT_REDIS_CACHE_TTL_SECONDS,
    resolveRedisCacheTtlSeconds,
    resolveRedisUrl,
} from '../../infrastructure/redisConfig';

describe('redisConfig', () => {
    it('resolveRedisUrl returns undefined when unset', () => {
        expect(resolveRedisUrl({})).toBeUndefined();
        expect(resolveRedisUrl({ REDIS_URL: '   ' })).toBeUndefined();
    });

    it('resolveRedisUrl trims value', () => {
        expect(resolveRedisUrl({ REDIS_URL: ' redis://localhost:6379 ' })).toBe(
            'redis://localhost:6379'
        );
    });

    it('resolveRedisCacheTtlSeconds falls back to default', () => {
        expect(resolveRedisCacheTtlSeconds({})).toBe(DEFAULT_REDIS_CACHE_TTL_SECONDS);
        expect(resolveRedisCacheTtlSeconds({ REDIS_CACHE_TTL_SECONDS: '0' })).toBe(
            DEFAULT_REDIS_CACHE_TTL_SECONDS
        );
    });

    it('resolveRedisCacheTtlSeconds parses positive integer', () => {
        expect(resolveRedisCacheTtlSeconds({ REDIS_CACHE_TTL_SECONDS: '120' })).toBe(120);
    });
});
