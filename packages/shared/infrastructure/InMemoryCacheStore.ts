import type { CacheStore } from '../application/CacheStore';

interface CacheEntry {
    value: string;
    expiresAt: number | null;
}

/** In-process cache for tests and local dev without Redis. */
export class InMemoryCacheStore implements CacheStore {
    private readonly entries = new Map<string, CacheEntry>();

    async get(key: string): Promise<string | null> {
        const entry = this.entries.get(key);
        if (!entry) {
            return null;
        }
        if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
            this.entries.delete(key);
            return null;
        }
        return entry.value;
    }

    async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
        const expiresAt =
            ttlSeconds !== undefined && ttlSeconds > 0
                ? Date.now() + ttlSeconds * 1000
                : null;
        this.entries.set(key, { value, expiresAt });
    }

    async delete(key: string): Promise<void> {
        this.entries.delete(key);
    }

    async deleteMany(keys: string[]): Promise<void> {
        for (const key of keys) {
            this.entries.delete(key);
        }
    }
}
