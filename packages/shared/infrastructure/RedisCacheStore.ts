import { createClient, type RedisClientType } from 'redis';

import type { CacheStore } from '../application/CacheStore';

export class RedisCacheStore implements CacheStore {
    private readonly client: RedisClientType;
    private connected = false;

    constructor(
        private readonly url: string,
        private readonly defaultTtlSeconds: number
    ) {
        this.client = createClient({ url: this.url });
        this.client.on('error', (error) => {
            console.error('Redis client error', error);
        });
    }

    async connect(): Promise<void> {
        if (!this.connected) {
            await this.client.connect();
            this.connected = true;
        }
    }

    async disconnect(): Promise<void> {
        if (this.connected) {
            await this.client.quit();
            this.connected = false;
        }
    }

    async get(key: string): Promise<string | null> {
        return this.client.get(key);
    }

    async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
        const ttl = ttlSeconds ?? this.defaultTtlSeconds;
        await this.client.set(key, value, { EX: ttl });
    }

    async delete(key: string): Promise<void> {
        await this.client.del(key);
    }

    async deleteMany(keys: string[]): Promise<void> {
        if (keys.length === 0) {
            return;
        }
        await this.client.del(keys);
    }
}
