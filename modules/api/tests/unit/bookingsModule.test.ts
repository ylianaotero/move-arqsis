import { BookingStatus, type UsedCategoryMarker, type PreRegisteredGoodsProvider } from '@move/bookings';
import type { MoveCategory } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import {
    COMPANY_CLASSIFICATION_STRATEGY_ENV_VAR,
    INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR,
} from '../../src/bootstrap/classificationStrategy';
import { createBookingsModule } from '../../src/bootstrap/bookingsModule';
import { createStubLlmProvider } from '../doubles/stubProviders';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

const FUTURE_DATE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
const PRE_REGISTERED_GOODS_PROVIDER: PreRegisteredGoodsProvider = {
    findById: async () => null,
};
const USED_CATEGORY_MARKER: UsedCategoryMarker = {
    markCategoriesUsed: async () => undefined,
};

describe('createBookingsModule', () => {
    it('wires each use case with its own strategy and classifies a booking', async () => {
        const mod = await createBookingsModule({
            categories: CATEGORIES,
            individualStrategyId: 'keyword',
            companyStrategyId: 'keyword',
            preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
            usedCategoryMarker: USED_CATEGORY_MARKER,
        });

        expect(mod.individualStrategyId).toBe('keyword');
        expect(mod.companyStrategyId).toBe('keyword');
        expect(mod.categoriesCount).toBe(2);

        const booking = await mod.createIndividualBooking.execute({
            customerId: 'cust-1',
            origin: 'Centro',
            destination: 'Pocitos',
            date: FUTURE_DATE,
            goods: [{ description: 'dos monitores' }],
        });

        expect(booking.status).toBe(BookingStatus.ReadyForPayment);
        expect(booking.inferredCategoryId).toBe('56');
        expect(mod.operatorNotifier.pending).toHaveLength(0);
    });

    it('resolves each strategy from its own environment variable', async () => {
        const mod = await createBookingsModule({
            categories: CATEGORIES,
            env: {
                [INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR]: 'llm',
                [COMPANY_CLASSIFICATION_STRATEGY_ENV_VAR]: 'keyword',
            },
            providers: { llmProvider: createStubLlmProvider('56') },
            preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
            usedCategoryMarker: USED_CATEGORY_MARKER,
        });

        expect(mod.individualStrategyId).toBe('llm');
        expect(mod.companyStrategyId).toBe('keyword');
    });

    it('fails if an environment variable has an invalid value', async () => {
        await expect(
            createBookingsModule({
                categories: CATEGORIES,
                env: { [INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR]: 'no-existe' },
                preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
                usedCategoryMarker: USED_CATEGORY_MARKER,
            })
        ).rejects.toThrow(INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR);
    });
});
