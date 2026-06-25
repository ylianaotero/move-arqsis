import type pg from 'pg';
import type { CacheStore } from '@move/shared/application';

import type { FrequentCustomerRanking } from '../application/ports/FrequentCustomerRanking';
import { InMemoryFrequentCustomerRanking } from './InMemoryFrequentCustomerRanking';
import {
    DEFAULT_RANKING_REFRESH_DEBOUNCE_MS,
    DEFAULT_RANKING_WINDOW_DAYS,
    DEFAULT_TOP_FREQUENT_CUSTOMERS_LIMIT,
    type RankingConfig,
} from './rankingConfig';
import { rankingCacheKeys } from './rankingCacheKeys';

interface FrequentCustomerRow {
    customer_id: string;
    booking_count: number;
}

export interface FrequentCustomerRankingServiceDeps {
    pool: pg.Pool;
    cache?: CacheStore;
    limit?: number;
    windowDays?: number;
    refreshDebounceMs?: number;
    /** Called after each successful refresh (e.g. catalog warm-up for top customers). */
    onRefresh?: (topCustomerIds: string[]) => Promise<void>;
}

export interface FrequentCustomerRankingLifecycle {
    startPeriodicRefresh(intervalMs: number): void;
    stopPeriodicRefresh(): void;
}

/**
 * Postgres-backed top-N frequent enterprise customer ranking with optional Redis cache.
 */
export class FrequentCustomerRankingService
    implements FrequentCustomerRanking, FrequentCustomerRankingLifecycle
{
    private readonly limit: number;
    private readonly windowDays: number;
    private readonly refreshDebounceMs: number;
    private topFrequentIds = new Set<string>();
    private refreshTimer: ReturnType<typeof setInterval> | null = null;
    private debouncedRefreshTimer: ReturnType<typeof setTimeout> | null = null;
    private refreshInFlight: Promise<void> | null = null;

    constructor(private readonly deps: FrequentCustomerRankingServiceDeps) {
        this.limit = deps.limit ?? DEFAULT_TOP_FREQUENT_CUSTOMERS_LIMIT;
        this.windowDays = deps.windowDays ?? DEFAULT_RANKING_WINDOW_DAYS;
        this.refreshDebounceMs = deps.refreshDebounceMs ?? DEFAULT_RANKING_REFRESH_DEBOUNCE_MS;
    }

    async isTopFrequent(customerId: string): Promise<boolean> {
        if (this.topFrequentIds.size === 0) {
            await this.refresh();
        }
        return this.topFrequentIds.has(customerId);
    }

    async getTopFrequentCustomerIds(): Promise<string[]> {
        if (this.topFrequentIds.size === 0) {
            await this.refresh();
        }
        return [...this.topFrequentIds];
    }

    async recordCompanyBooking(customerId: string, _createdAt: Date): Promise<void> {
        const key = rankingCacheKeys.weeklyCount(customerId);
        if (this.deps.cache) {
            const current = await this.deps.cache.get(key);
            const count = current ? Number.parseInt(current, 10) + 1 : 1;
            const ttlSeconds = (this.windowDays + 1) * 24 * 60 * 60;
            await this.deps.cache.set(key, String(count), ttlSeconds);
        }
        this.scheduleDebouncedRefresh();
    }

    async refresh(): Promise<void> {
        if (this.refreshInFlight) {
            return this.refreshInFlight;
        }

        this.refreshInFlight = this.doRefresh().finally(() => {
            this.refreshInFlight = null;
        });
        return this.refreshInFlight;
    }

    startPeriodicRefresh(intervalMs: number): void {
        this.stopPeriodicRefresh();
        this.refreshTimer = setInterval(() => {
            void this.refresh().catch((error) => {
                console.error('Frequent customer ranking refresh failed', error);
            });
        }, intervalMs);
        if (typeof this.refreshTimer.unref === 'function') {
            this.refreshTimer.unref();
        }
    }

    stopPeriodicRefresh(): void {
        if (this.refreshTimer) {
            clearInterval(this.refreshTimer);
            this.refreshTimer = null;
        }
        if (this.debouncedRefreshTimer) {
            clearTimeout(this.debouncedRefreshTimer);
            this.debouncedRefreshTimer = null;
        }
    }

    private scheduleDebouncedRefresh(): void {
        if (this.debouncedRefreshTimer) {
            clearTimeout(this.debouncedRefreshTimer);
        }
        this.debouncedRefreshTimer = setTimeout(() => {
            this.debouncedRefreshTimer = null;
            void this.refresh().catch((error) => {
                console.error('Debounced frequent customer ranking refresh failed', error);
            });
        }, this.refreshDebounceMs);
        if (typeof this.debouncedRefreshTimer.unref === 'function') {
            this.debouncedRefreshTimer.unref();
        }
    }

    private async doRefresh(): Promise<void> {
        const topCustomerIds = await this.queryTopFrequentCustomerIds();
        this.topFrequentIds = new Set(topCustomerIds);
        await this.persistTopFrequentToCache(topCustomerIds);
        if (this.deps.onRefresh) {
            await this.deps.onRefresh(topCustomerIds);
        }
    }

    private async queryTopFrequentCustomerIds(): Promise<string[]> {
        const result = await this.deps.pool.query<FrequentCustomerRow>(
            `SELECT b.customer_id, COUNT(*)::int AS booking_count
             FROM core.bookings b
             WHERE b.created_at >= NOW() - ($1::int * INTERVAL '1 day')
               AND EXISTS (
                   SELECT 1
                   FROM core.pre_registered_goods g
                   WHERE g.user_id = b.customer_id
               )
             GROUP BY b.customer_id
             ORDER BY booking_count DESC, b.customer_id ASC
             LIMIT $2`,
            [this.windowDays, this.limit]
        );

        return result.rows.map((row) => row.customer_id);
    }

    private async persistTopFrequentToCache(topCustomerIds: string[]): Promise<void> {
        if (!this.deps.cache) {
            return;
        }
        const ttlSeconds = Math.max(60, Math.floor(this.windowDays * 24 * 60 * 60 / 2));
        await this.deps.cache.set(
            rankingCacheKeys.topFrequent,
            JSON.stringify(topCustomerIds),
            ttlSeconds
        );
    }
}

export function createFrequentCustomerRanking(
    deps: FrequentCustomerRankingServiceDeps | { config: RankingConfig; pool?: pg.Pool; cache?: CacheStore }
): FrequentCustomerRanking & Partial<FrequentCustomerRankingLifecycle> {
    if (!('pool' in deps) || !deps.pool) {
        const config = 'config' in deps ? deps.config : undefined;
        return new InMemoryFrequentCustomerRanking(
            config?.limit ?? DEFAULT_TOP_FREQUENT_CUSTOMERS_LIMIT,
            config?.windowDays ?? DEFAULT_RANKING_WINDOW_DAYS
        );
    }

    const service = new FrequentCustomerRankingService({
        pool: deps.pool,
        cache: deps.cache,
        limit: 'config' in deps ? deps.config.limit : deps.limit,
        windowDays: 'config' in deps ? deps.config.windowDays : deps.windowDays,
    });
    return service;
}
