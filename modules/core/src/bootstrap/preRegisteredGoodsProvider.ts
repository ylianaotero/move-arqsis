import type { PreRegisteredGoodsProvider } from '@move/bookings';
import type { CachedCatalogReader } from '@move/catalog';

/**
 * Adapter that lets the bookings module (F4.2) read pre-registered goods via
 * {@link CachedCatalogReader} (Redis → Postgres), without bookings depending on catalog repos.
 */
export function createPreRegisteredGoodsProvider(
    catalogReader: CachedCatalogReader
): PreRegisteredGoodsProvider {
    return {
        async findById(companyId: string, goodId: string) {
            const good = await catalogReader.findPreRegisteredGood(companyId, goodId);
            if (!good) {
                return null;
            }
            return {
                id: good.id,
                companyId: good.companyId,
                description: good.description,
                categoryId: good.categoryId,
                value: good.value,
                size: good.size,
            };
        },
    };
}
