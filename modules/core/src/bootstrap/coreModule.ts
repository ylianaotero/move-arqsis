import {
    InMemoryBookingRepository,
    InMemoryOperatorInbox,
    InMemoryCustomerNotifier,
} from '@move/bookings';
import type { EventBus } from '@move/shared/application';
import { InMemoryEventBus } from '@move/shared/infrastructure';

import { createBookingsModule, type BookingsModule } from './bookingsModule';
import { createCatalogModule, type CatalogModule } from './catalogModule';
import { createPreRegisteredGoodsProvider } from './preRegisteredGoodsProvider';
import { createBookingRuleUsageChecker } from './bookingRuleUsageChecker';
import { registerOperatorInboxHandler } from './operatorInboxHandler';
import { registerCustomerRejectionHandler } from './customerRejectionHandler';

export interface CreateCoreModuleOptions {
    catalogModule?: CatalogModule;
    bookingsModule?: (catalogModule: CatalogModule) => BookingsModule | Promise<BookingsModule>;
}

export interface CoreModule {
    bookings: BookingsModule;
    catalog: CatalogModule;
    eventBus: EventBus;
    operatorInbox: InMemoryOperatorInbox;
    customerNotifier: InMemoryCustomerNotifier;
}

export async function createCoreModule(
    options: CreateCoreModuleOptions = {}
): Promise<CoreModule> {
    const bookingRepository = new InMemoryBookingRepository();

    const eventBus = new InMemoryEventBus((topic, error) => {
        console.error(`Event handler failed for ${topic}`, error);
    });

    const operatorInbox = new InMemoryOperatorInbox();
    const customerNotifier = new InMemoryCustomerNotifier();

    registerOperatorInboxHandler(eventBus, operatorInbox);
    registerCustomerRejectionHandler(eventBus, customerNotifier);

    const catalogModule =
        options.catalogModule ??
        createCatalogModule({
            ruleUsageChecker: createBookingRuleUsageChecker(bookingRepository),
        });

    const bookingsModule = options.bookingsModule
        ? await options.bookingsModule(catalogModule)
        : await createBookingsModule({
              repository: bookingRepository,
              preRegisteredGoods: createPreRegisteredGoodsProvider(
                  catalogModule.companyPreRegistrationRepository
              ),
              eventPublisher: eventBus,
              isValidCategoryId: (categoryId) =>
                  catalogModule.categoryRepository.exists(categoryId),
          });

    return {
        bookings: bookingsModule,
        catalog: catalogModule,
        eventBus,
        operatorInbox,
        customerNotifier,
    };
}