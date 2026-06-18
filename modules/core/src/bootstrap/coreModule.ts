import {
    InMemoryBookingRepository,
    InMemoryOperatorInbox,
    InMemoryCustomerNotifier,
    PostgresBookingRepository,
    type BookingRepository,
} from '@move/bookings';
import {
    PostgresCategoryRepository,
    PostgresCategoryRuleRepository,
    PostgresCompanyPreRegistrationRepository,
} from '@move/catalog';
import type { MoveCategory } from '@move/shared/domain';
import type { EventBus } from '@move/shared/application';
import { createPgPool, InMemoryEventBus } from '@move/shared/infrastructure';

import { createBookingsModule, type BookingsModule } from './bookingsModule';
import { createCatalogModule, type CatalogModule } from './catalogModule';
import { createPreRegisteredGoodsProvider } from './preRegisteredGoodsProvider';
import { createBookingRuleUsageChecker } from './bookingRuleUsageChecker';
import { registerOperatorInboxHandler } from './operatorInboxHandler';
import { registerCustomerRejectionHandler } from './customerRejectionHandler';

export interface CreateCoreModuleOptions {
    catalogModule?: CatalogModule;
    bookingsModule?: (catalogModule: CatalogModule) => BookingsModule | Promise<BookingsModule>;
    /** When set (or via `DATABASE_URL` env), wires Postgres adapters for bookings + catalog. */
    databaseUrl?: string;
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
    const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
    const corePool = databaseUrl ? createPgPool(databaseUrl, 'core') : undefined;
    const bookingRepository = corePool
        ? new PostgresBookingRepository(corePool)
        : new InMemoryBookingRepository();

    const eventBus = new InMemoryEventBus((topic, error) => {
        console.error(`Event handler failed for ${topic}`, error);
    });

    const operatorInbox = new InMemoryOperatorInbox();
    const customerNotifier = new InMemoryCustomerNotifier();

    registerOperatorInboxHandler(eventBus, operatorInbox);
    registerCustomerRejectionHandler(eventBus, customerNotifier);

    const catalogModule =
        options.catalogModule ??
        (await createDefaultCatalogModule(bookingRepository, corePool));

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

async function createDefaultCatalogModule(
    bookingRepository: BookingRepository,
    corePool?: ReturnType<typeof createPgPool>
): Promise<CatalogModule> {
    const ruleUsageChecker = createBookingRuleUsageChecker(bookingRepository);

    if (!corePool) {
        return createCatalogModule({ ruleUsageChecker });
    }

    const categoryRepository = new PostgresCategoryRepository(corePool);
    const existingCategories = await categoryRepository.list();

    return createCatalogModule({
        ruleUsageChecker,
        categoryRepository,
        categoryRuleRepository: new PostgresCategoryRuleRepository(corePool),
        companyPreRegistrationRepository: new PostgresCompanyPreRegistrationRepository(corePool),
        nextAdminCategoryId: nextAdminCategoryId(existingCategories),
    });
}

function nextAdminCategoryId(categories: MoveCategory[]): number {
    const maxId = categories.reduce((max, category) => {
        const numericId = Number(category.id);
        return Number.isInteger(numericId) && numericId > max ? numericId : max;
    }, 0);
    return maxId + 1;
}
