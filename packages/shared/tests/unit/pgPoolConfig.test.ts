import { describe, expect, it } from 'vitest';

import {
    DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS,
    DEFAULT_PG_POOL_IDLE_TIMEOUT_MS,
    DEFAULT_PG_POOL_MAX,
    resolvePgPoolOptions,
} from '../../infrastructure/pgPoolConfig';

describe('resolvePgPoolOptions', () => {
    it('uses defaults when env vars are missing', () => {
        expect(resolvePgPoolOptions({})).toEqual({
            max: DEFAULT_PG_POOL_MAX,
            idleTimeoutMillis: DEFAULT_PG_POOL_IDLE_TIMEOUT_MS,
            connectionTimeoutMillis: DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS,
        });
    });

    it('reads pool limits from env', () => {
        expect(
            resolvePgPoolOptions({
                PG_POOL_MAX: '20',
                PG_POOL_IDLE_TIMEOUT_MS: '60000',
                PG_POOL_CONNECTION_TIMEOUT_MS: '8000',
            })
        ).toEqual({
            max: 20,
            idleTimeoutMillis: 60_000,
            connectionTimeoutMillis: 8_000,
        });
    });

    it('falls back to defaults for invalid values', () => {
        expect(
            resolvePgPoolOptions({
                PG_POOL_MAX: '0',
                PG_POOL_IDLE_TIMEOUT_MS: 'abc',
            })
        ).toEqual({
            max: DEFAULT_PG_POOL_MAX,
            idleTimeoutMillis: DEFAULT_PG_POOL_IDLE_TIMEOUT_MS,
            connectionTimeoutMillis: DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS,
        });
    });
});
