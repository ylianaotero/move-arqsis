import { BookingStatus, type PreRegisteredGoodsProvider } from '@move/bookings';
import type { MoveCategory } from '@move/shared/domain';
import { InMemoryEventBus } from '@move/shared/infrastructure';
import { createTransfersModule } from '@move/transfers';
import { describe, expect, it } from 'vitest';

import { createBookingsModule } from '../../src/bootstrap/bookingsModule';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
];

const FUTURE_DATE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
const PRE_REGISTERED_GOODS_PROVIDER: PreRegisteredGoodsProvider = {
    findById: async () => null,
};

/**
 * Simulates cross-container messaging with a shared in-process bus (same contract as RabbitMQ).
 */
describe('bookings.created event wiring', () => {
    it('registers a transfer when core publishes after auto-classified booking', async () => {
        const sharedBus = new InMemoryEventBus();

        const transfers = createTransfersModule({ eventSubscriber: sharedBus });

        const bookings = await createBookingsModule({
            categories: CATEGORIES,
            individualStrategyId: 'keyword',
            companyStrategyId: 'keyword',
            preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
            crossContainerEventPublisher: sharedBus,
            localEventPublisher: sharedBus,
        });

        const booking = await bookings.createIndividualBooking.execute({
            customerId: 'cust-1',
            origin: 'Centro',
            destination: 'Pocitos',
            date: FUTURE_DATE,
            goods: [{ description: 'dos monitores' }],
        });

        expect(booking.status).toBe(BookingStatus.ReadyForPayment);

        const transfersList = await transfers.queryTransfers.list();
        expect(transfersList).toHaveLength(1);
        expect(transfersList[0]?.bookingId).toBe(booking.id);
        expect(transfersList[0]?.customerId).toBe('cust-1');
    });

    it('does not publish bookings.created when booking requires manual classification', async () => {
        const sharedBus = new InMemoryEventBus();
        const transfers = createTransfersModule({ eventSubscriber: sharedBus });

        const bookings = await createBookingsModule({
            categories: CATEGORIES,
            individualStrategyId: 'keyword',
            companyStrategyId: 'keyword',
            preRegisteredGoods: PRE_REGISTERED_GOODS_PROVIDER,
            crossContainerEventPublisher: sharedBus,
            operatorNotifier: { notifyUnclassifiedBooking: async () => {} },
        });

        const booking = await bookings.createIndividualBooking.execute({
            customerId: 'cust-1',
            origin: 'Centro',
            destination: 'Pocitos',
            date: FUTURE_DATE,
            goods: [{ description: 'xyzzy qwerty plumbus' }],
        });

        expect(booking.status).toBe(BookingStatus.RequiresManualClassification);
        expect(await transfers.queryTransfers.list()).toHaveLength(0);
    });
});
