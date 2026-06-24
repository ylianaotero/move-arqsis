import { BookingStatus, type PreRegisteredGoodsProvider } from '@move/bookings';
import { describe, expect, it } from 'vitest';

import {
    INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR,
} from '../../src/bootstrap/classificationStrategy';
import { createCoreModule } from '../../src/bootstrap/coreModule';
import { createPreRegisteredGoodsProvider } from '../../src/bootstrap/preRegisteredGoodsProvider';
import { createBookingsModule } from '../../src/bootstrap/bookingsModule';
import { createCatalogModule } from '../../src/bootstrap/catalogModule';
import { createBookingRuleUsageChecker } from '../../src/bootstrap/bookingRuleUsageChecker';
import { InMemoryBookingRepository } from '@move/bookings';
import { CENTRO, POCITOS } from '../fixtures/geoLocations';

const FUTURE_DATE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

describe('category refresh wiring', () => {
    it('refreshes the classifier when F8 creates a category', async () => {
        const previousStrategy = process.env[INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR];
        process.env[INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR] = 'keyword';

        try {
            const core = await createCoreModule();
            expect((await core.bookings.goodsClassifier.classify('violines')).categoryId).toBeNull();

            await core.catalog.manageCategories.create({
                nameEs: 'Instrumentos musicales',
                nameEn: 'Musical instruments',
                description: 'violines y guitarras',
            });

            const booking = await core.bookings.createIndividualBooking.execute({
                customerId: 'cust-1',
                origin: CENTRO,
                destination: POCITOS,
                date: FUTURE_DATE,
                goods: [{ description: 'violines' }],
            });

            expect(booking.status).toBe(BookingStatus.ReadyForPayment);
            expect(booking.inferredCategoryId).not.toBeNull();
        } finally {
            if (previousStrategy === undefined) {
                delete process.env[INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR];
            } else {
                process.env[INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR] = previousStrategy;
            }
        }
    });

    it('wires onCategoriesChanged from the composition root without custom modules', async () => {
        let refreshCount = 0;
        const repository = new InMemoryBookingRepository();
        let refreshClassifierCategories: () => Promise<void> = async () => {};

        const catalog = createCatalogModule({
            ruleUsageChecker: createBookingRuleUsageChecker(repository),
            onCategoriesChanged: () => refreshClassifierCategories(),
        });

        const bookings = await createBookingsModule({
            categories: [],
            individualStrategyId: 'keyword',
            preRegisteredGoods: createPreRegisteredGoodsProvider(catalog.catalogReader),
        });

        refreshClassifierCategories = async () => {
            refreshCount += 1;
            await bookings.goodsClassifier.refreshCategories(await catalog.catalogReader.listCategories());
        };

        await catalog.manageCategories.create({
            nameEs: 'Instrumentos musicales',
            nameEn: 'Musical instruments',
            description: 'violines',
        });

        expect(refreshCount).toBe(1);
        expect((await bookings.goodsClassifier.classify('violines')).categoryId).not.toBeNull();
    });
});
