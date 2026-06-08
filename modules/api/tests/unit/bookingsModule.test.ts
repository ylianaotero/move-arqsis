import { BookingStatus, type PreRegisteredGoodsProvider } from '@move/bookings';
import type { EventPublisher } from '@move/shared/application';
import type { MoveCategory } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import { CLASSIFICATION_STRATEGY_ENV_VAR } from '../../src/bootstrap/classificationStrategy';
import { createBookingsModule } from '../../src/bootstrap/bookingsModule';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

const FUTURE_DATE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
const PRE_REGISTERED_GOODS_PROVIDER: PreRegisteredGoodsProvider = {
    findById: async () => null,
};
const EVENT_PUBLISHER: EventPublisher = {
    publish: async () => undefined,
};

describe('createBookingsModule', () => {
    it('wires the use case with the given strategy and classifies a booking', async () => {
        const mod = await createBookingsModule({
            categories: CATEGORIES,
            strategyId: 'keyword',
            preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
            eventPublisher: EVENT_PUBLISHER,
        });

        expect(mod.strategyId).toBe('keyword');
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

    it('resolves the strategy from the environment variable', async () => {
        const mod = await createBookingsModule({
            categories: CATEGORIES,
            env: { [CLASSIFICATION_STRATEGY_ENV_VAR]: 'keyword' },
            preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
            eventPublisher: EVENT_PUBLISHER,
        });

        expect(mod.strategyId).toBe('keyword');
    });

    it('fails if the environment variable has an invalid value', async () => {
        await expect(
            createBookingsModule({
                categories: CATEGORIES,
                env: { [CLASSIFICATION_STRATEGY_ENV_VAR]: 'no-existe' },
                preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
                eventPublisher: EVENT_PUBLISHER,
            })
        ).rejects.toThrow(CLASSIFICATION_STRATEGY_ENV_VAR);
    });
});
