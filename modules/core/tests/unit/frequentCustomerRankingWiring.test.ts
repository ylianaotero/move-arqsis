import { describe, expect, it, vi } from 'vitest';

import { createFrequentCustomerRankingWiring } from '../../src/bootstrap/frequentCustomerRanking';

describe('createFrequentCustomerRankingWiring', () => {
    it('returns an in-memory ranking when Postgres is not configured', async () => {
        const { ranking } = await createFrequentCustomerRankingWiring({});

        await expect(ranking.getTopFrequentCustomerIds()).resolves.toEqual([]);
    });

    it('warms pre-registration cache for top customers on refresh', async () => {
        const query = vi.fn().mockResolvedValue({
            rows: [{ customer_id: 'top-1', booking_count: 5 }],
        });
        const listPreRegistration = vi.fn().mockResolvedValue({ userId: 'top-1', goods: [] });

        const { ranking, lifecycle } = await createFrequentCustomerRankingWiring({
            pool: { query } as never,
            catalogReader: { listPreRegistration } as never,
        });

        await ranking.refresh();

        expect(listPreRegistration).toHaveBeenCalledWith('top-1');
        lifecycle?.stopPeriodicRefresh();
    });
});
