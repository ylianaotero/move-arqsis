import { BookingStatus, type PreRegisteredGoodsProvider } from '@move/bookings';
import type { MoveCategory } from '@move/shared/domain';
import { InMemoryEventBus } from '@move/shared/infrastructure';
import { createTransfersModule } from '@move/transfers';
import { describe, expect, it } from 'vitest';

import { createCoreModule } from '../../src/bootstrap/coreModule';
import { CENTRO, POCITOS } from '../fixtures/geoLocations';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
];

const FUTURE_DATE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
const PRE_REGISTERED_GOODS_PROVIDER: PreRegisteredGoodsProvider = {
    findById: async (userId, goodId) => {
        if (goodId === '56') return { id: '56', userId: 'cust-1', description: 'monitores', categoryId: '56', value: 100, size: 1 };
        return null;
    },
};

describe('payment.updated event wiring', () => {
    it('registers a transfer when core receives payment.updated for a ready booking', async () => {
        process.env.DATABASE_URL = '';
        process.env.REDIS_URL = '';
        process.env.RABBITMQ_URL = '';
        process.env.MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY = 'keyword';
        const sharedBus = new InMemoryEventBus();

        const transfers = createTransfersModule({ eventSubscriber: sharedBus });

        const core = await createCoreModule({
            eventSubscriber: sharedBus,
            crossContainerEventPublisher: sharedBus,
        });

        // Seed a pre-registered good
        const good = await core.catalog.manageCompanyPreRegistration.registerGood({
            userId: 'cust-1',
            description: 'monitores',
            categoryId: '56',
            value: 100,
            size: 1
        });

        // Seed a booking
        const booking = await core.bookings.createCompanyBooking.execute({
            customerId: 'cust-1',
            origin: CENTRO,
            destination: POCITOS,
            date: FUTURE_DATE,
            goods: [good.id]
        });

        // Publish payment updated event
        await sharedBus.publish({
            topic: 'payment.updated',
            payload: {
                paymentId: 'pay-1',
                customId: booking.id,
                status: 'APPROVED',
                operationMessage: 'Approved'
            },
            occurredAt: new Date()
        });

        const transfersList = await transfers.queryTransfers.list();
        expect(transfersList).toHaveLength(1);
        expect(transfersList[0]?.bookingId).toBe(booking.id);
        expect(transfersList[0]?.customerId).toBe('cust-1');
    });
});
