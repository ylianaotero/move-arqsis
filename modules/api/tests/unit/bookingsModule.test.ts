import { BookingStatus } from '@move/bookings';
import type { MoveCategory } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import { CLASSIFICATION_STRATEGY_ENV_VAR } from '../../src/composition/classificationStrategy';
import { createBookingsModule } from '../../src/composition/bookingsModule';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

const FUTURE_DATE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

describe('createBookingsModule', () => {
    it('wires the use case with the given strategy and classifies a booking', async () => {
        const mod = await createBookingsModule({ categories: CATEGORIES, strategyId: 'keyword' });

        expect(mod.strategyId).toBe('keyword');
        expect(mod.categoriesCount).toBe(2);

        const booking = await mod.createPrivateBooking.execute({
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
        });

        expect(mod.strategyId).toBe('keyword');
    });

    it('fails if the environment variable has an invalid value', async () => {
        await expect(
            createBookingsModule({
                categories: CATEGORIES,
                env: { [CLASSIFICATION_STRATEGY_ENV_VAR]: 'no-existe' },
            })
        ).rejects.toThrow(CLASSIFICATION_STRATEGY_ENV_VAR);
    });
});
