import type { CachedCatalogReader } from '@move/catalog';

import type { CategorySurchargeResolver } from '@move/bookings';

export function createCoreCategorySurchargeResolver(
    catalogReader: CachedCatalogReader
): CategorySurchargeResolver {
    return {
        async maxSurchargePercentForCategoryIds(categoryIds) {
            const uniqueIds = [...new Set(categoryIds)];
            let max = 0;

            for (const categoryId of uniqueIds) {
                const rule = await catalogReader.findCategoryRule(categoryId);
                if (rule && rule.costSurchargePercent > max) {
                    max = rule.costSurchargePercent;
                }
            }

            return max;
        },
    };
}
