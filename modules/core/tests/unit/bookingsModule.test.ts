import { BookingStatus, type PreRegisteredGoodsProvider } from '@move/bookings';
import type { MoveCategory } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import { INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR } from '../../src/bootstrap/classificationStrategy';
import { createBookingsModule } from '../../src/bootstrap/bookingsModule';
import {
    createStubEmbeddingProvider,
    createStubLlmProvider,
    createStubPaymentClient,
} from '../doubles/stubProviders';
import { CENTRO, POCITOS } from '../fixtures/geoLocations';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

const FUTURE_DATE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
const PRE_REGISTERED_GOODS_PROVIDER: PreRegisteredGoodsProvider = {
    findById: async () => null,
};
const STUB_PAYMENT_CLIENT = createStubPaymentClient();
describe('createBookingsModule', () => {
    it('wires individual booking with classification strategy', async () => {
        const mod = await createBookingsModule({
            categories: CATEGORIES,
            individualStrategyId: 'keyword',
            paymentClient: STUB_PAYMENT_CLIENT,
            preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
        });

        expect(mod.individualStrategyId).toBe('keyword');
        expect(mod.categoriesCount).toBe(2);

        const booking = await mod.createIndividualBooking.execute({
            customerId: 'cust-1',
            origin: CENTRO,
            destination: POCITOS,
            date: FUTURE_DATE,
            goods: [{ description: 'dos monitores' }],
        });

        expect(booking.status).toBe(BookingStatus.ReadyForPayment);
        expect(booking.inferredCategoryId).toBe('56');
        expect(mod.operatorNotifier.pending).toHaveLength(0);
    });

    it('resolves strategy from MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY', async () => {
        const mod = await createBookingsModule({
            categories: CATEGORIES,
            env: {
                [INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR]: 'llm',
            },
            paymentClient: STUB_PAYMENT_CLIENT,
            providers: {
                embeddingProvider: createStubEmbeddingProvider(),
                llmProvider: createStubLlmProvider('56'),
            },
            preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
        });

        expect(mod.individualStrategyId).toBe('llm');
    });

    it('fails if an environment variable has an invalid value', async () => {
        await expect(
            createBookingsModule({
                categories: CATEGORIES,
                env: { [INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR]: 'no-existe' },
                paymentClient: STUB_PAYMENT_CLIENT,
                preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
            })
        ).rejects.toThrow(INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR);
    });
});
