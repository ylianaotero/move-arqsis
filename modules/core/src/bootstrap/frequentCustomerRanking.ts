import type { CacheStore } from '@move/shared/application';
import type { CachedCatalogReader } from '@move/catalog';
import {
    FrequentCustomerRankingService,
    createFrequentCustomerRanking,
    resolveRankingConfig,
    type FrequentCustomerRanking,
    type FrequentCustomerRankingLifecycle,
} from '@move/bookings';
import type { MoveMetricsRegistry } from '@move/shared/infrastructure';
import type pg from 'pg';

export interface FrequentCustomerRankingWiring {
    ranking: FrequentCustomerRanking;
    lifecycle?: FrequentCustomerRankingLifecycle;
}

export async function createFrequentCustomerRankingWiring(options: {
    pool?: pg.Pool;
    cache?: CacheStore;
    catalogReader?: CachedCatalogReader;
    env?: NodeJS.ProcessEnv;
    metrics?: MoveMetricsRegistry;
}): Promise<FrequentCustomerRankingWiring> {
    const config = resolveRankingConfig(options.env);

    if (!options.pool) {
        return {
            ranking: createFrequentCustomerRanking({ config }),
        };
    }

    const service = new FrequentCustomerRankingService({
        pool: options.pool,
        cache: options.cache,
        limit: config.limit,
        windowDays: config.windowDays,
        onRefresh: async (topCustomerIds: string[]) => {
            options.metrics?.topFrequentCustomersCount.set(topCustomerIds.length);
            if (options.catalogReader) {
                await Promise.all(
                    topCustomerIds.map((customerId: string) =>
                        options.catalogReader!.listPreRegistration(customerId)
                    )
                );
            }
        },
    });

    await service.refresh();
    service.startPeriodicRefresh(config.refreshIntervalMs);

    return {
        ranking: service,
        lifecycle: service,
    };
}
