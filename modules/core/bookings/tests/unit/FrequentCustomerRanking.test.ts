import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryCacheStore } from '@move/shared/infrastructure';

import { InMemoryFrequentCustomerRanking } from '../../src/infrastructure/InMemoryFrequentCustomerRanking';
import { FrequentCustomerRankingService } from '../../src/infrastructure/FrequentCustomerRankingService';
import { rankingCacheKeys } from '../../src/infrastructure/rankingCacheKeys';

describe('InMemoryFrequentCustomerRanking', () => {
    let ranking: InMemoryFrequentCustomerRanking;
    const now = new Date('2026-06-01T12:00:00Z');

    beforeEach(() => {
        ranking = new InMemoryFrequentCustomerRanking(3, 7, () => now);
        ranking.registerEnterpriseCustomer('company-a');
        ranking.registerEnterpriseCustomer('company-b');
        ranking.registerEnterpriseCustomer('company-c');
        ranking.registerEnterpriseCustomer('company-d');
    });

    it('returns the top-N customers by weekly booking count', async () => {
        for (let i = 0; i < 5; i++) {
            await ranking.recordCompanyBooking('company-a', now);
        }
        for (let i = 0; i < 3; i++) {
            await ranking.recordCompanyBooking('company-b', now);
        }
        await ranking.recordCompanyBooking('company-c', now);
        await ranking.recordCompanyBooking('company-d', now);

        await expect(ranking.getTopFrequentCustomerIds()).resolves.toEqual([
            'company-a',
            'company-b',
            'company-c',
        ]);
        await expect(ranking.isTopFrequent('company-a')).resolves.toBe(true);
        await expect(ranking.isTopFrequent('company-d')).resolves.toBe(false);
    });

    it('ignores bookings outside the rolling window', async () => {
        const oldDate = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
        for (let i = 0; i < 10; i++) {
            await ranking.recordCompanyBooking('company-a', oldDate);
        }
        await ranking.recordCompanyBooking('company-b', now);

        await expect(ranking.getTopFrequentCustomerIds()).resolves.toEqual(['company-b']);
    });

    it('uses customer id as tiebreaker when counts match', async () => {
        await ranking.recordCompanyBooking('company-c', now);
        await ranking.recordCompanyBooking('company-b', now);
        await ranking.recordCompanyBooking('company-a', now);

        await expect(ranking.getTopFrequentCustomerIds()).resolves.toEqual([
            'company-a',
            'company-b',
            'company-c',
        ]);
    });
});

describe('FrequentCustomerRankingService', () => {
    const query = vi.fn();

    beforeEach(() => {
        query.mockReset();
    });

    function buildService(cache?: InMemoryCacheStore) {
        return new FrequentCustomerRankingService({
            pool: { query } as never,
            cache,
            limit: 2,
            windowDays: 7,
            refreshDebounceMs: 0,
        });
    }

    it('loads top customers from Postgres on refresh', async () => {
        query.mockResolvedValueOnce({
            rows: [
                { customer_id: 'top-1', booking_count: 10 },
                { customer_id: 'top-2', booking_count: 8 },
            ],
        });

        const ranking = buildService();
        await ranking.refresh();

        await expect(ranking.getTopFrequentCustomerIds()).resolves.toEqual(['top-1', 'top-2']);
        await expect(ranking.isTopFrequent('top-1')).resolves.toBe(true);
        await expect(ranking.isTopFrequent('other')).resolves.toBe(false);
        expect(query).toHaveBeenCalledWith(expect.stringContaining('pre_registered_goods'), [7, 2]);
    });

    it('persists the top set to cache after refresh', async () => {
        query.mockResolvedValueOnce({
            rows: [{ customer_id: 'top-1', booking_count: 10 }],
        });

        const cache = new InMemoryCacheStore();
        const ranking = buildService(cache);
        await ranking.refresh();

        await expect(cache.get(rankingCacheKeys.topFrequent)).resolves.toBe(JSON.stringify(['top-1']));
    });

    it('increments weekly counters and debounces refresh after recordCompanyBooking', async () => {
        query
            .mockResolvedValueOnce({ rows: [{ customer_id: 'top-1', booking_count: 1 }] })
            .mockResolvedValueOnce({ rows: [{ customer_id: 'top-1', booking_count: 2 }] });

        const cache = new InMemoryCacheStore();
        const ranking = buildService(cache);
        await ranking.recordCompanyBooking('top-1', new Date());

        await expect(cache.get(rankingCacheKeys.weeklyCount('top-1'))).resolves.toBe('1');
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(query).toHaveBeenCalledTimes(1);
    });

    it('invokes onRefresh callback with the latest top customer ids', async () => {
        const onRefresh = vi.fn().mockResolvedValue(undefined);
        query.mockResolvedValueOnce({
            rows: [{ customer_id: 'top-1', booking_count: 3 }],
        });

        const ranking = new FrequentCustomerRankingService({
            pool: { query } as never,
            limit: 2,
            onRefresh,
        });
        await ranking.refresh();

        expect(onRefresh).toHaveBeenCalledWith(['top-1']);
    });
});
