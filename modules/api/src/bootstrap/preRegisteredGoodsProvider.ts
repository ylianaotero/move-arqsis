import type { PreRegisteredGoodsProvider } from '@move/bookings';
import type { CompanyPreRegistrationRepository } from '@move/catalog';

/**
 * Adapter that lets the bookings module (F4.2) read the company's pre-registered goods owned by the
 * catalog module (F3), without bookings depending on catalog directly.
 */
export function createPreRegisteredGoodsProvider(
    repository: CompanyPreRegistrationRepository
): PreRegisteredGoodsProvider {
    return {
        async findById(companyId: string, goodId: string) {
            const good = await repository.findGood(companyId, goodId);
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
