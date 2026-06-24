import {
    EventBusOperatorNotifier,
    InMemoryAssignedResourcesStore,
    InMemoryBookingRepository,
    InMemoryCustomerNotifier,
    PostgresAssignedResourcesStore,
    PostgresBookingRepository,
    type AssignedResourcesStore,
    type BookingRepository,
} from '@move/bookings';
import {
    PostgresCategoryRepository,
    PostgresCategoryRuleRepository,
    PostgresCompanyPreRegistrationRepository,
} from '@move/catalog';
import type { MoveCategory } from '@move/shared/domain';
import type { EventBus, EventSubscriber } from '@move/shared/application';
import {
    createOptionalCacheStore,
    createPgPool,
    InMemoryEventBus,
    RabbitMqEventPublisher,
    resolveRabbitMqUrl,
    resolveRedisCacheTtlSeconds,
} from '@move/shared/infrastructure';

import { createBookingCategorySnapshotProvider } from './bookingCategorySnapshotProvider';
import { createCoreCategorySurchargeResolver } from './coreCategorySurchargeResolver';
import { createBookingsModule, type BookingsModule } from './bookingsModule';
import { createCatalogModule, type CatalogModule } from './catalogModule';
import { createPreRegisteredGoodsProvider } from './preRegisteredGoodsProvider';
import { createBookingRuleUsageChecker } from './bookingRuleUsageChecker';
import { registerCustomerRejectionHandler } from './customerRejectionHandler';
import { registerTransferAssignedHandler } from './transferAssignedHandler';

export interface CreateCoreModuleOptions {
    catalogModule?: CatalogModule;
    bookingsModule?: (catalogModule: CatalogModule) => BookingsModule | Promise<BookingsModule>;
    /** When set (or via `DATABASE_URL` env), wires Postgres adapters for bookings + catalog. */
    databaseUrl?: string;
    /** Cross-container events consumed by core (e.g. transfers.assigned via RabbitMQ). */
    eventSubscriber?: EventSubscriber;
    assignedResourcesStore?: AssignedResourcesStore;
}

export interface CoreModule {
    bookings: BookingsModule;
    catalog: CatalogModule;
    eventBus: EventBus;
    customerNotifier: InMemoryCustomerNotifier;
    assignedResourcesStore: AssignedResourcesStore;
}

export async function createCoreModule(
    options: CreateCoreModuleOptions = {}
): Promise<CoreModule> {
    const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
    const corePool = databaseUrl ? createPgPool(databaseUrl, 'core') : undefined;
    const bookingRepository = corePool
        ? new PostgresBookingRepository(corePool)
        : new InMemoryBookingRepository();

    const localEventBus = new InMemoryEventBus((topic, error) => {
        console.error(`Event handler failed for ${topic}`, error);
    });

    const rabbitMqUrl = resolveRabbitMqUrl();
    const crossContainerEventPublisher = rabbitMqUrl
        ? new RabbitMqEventPublisher(rabbitMqUrl)
        : { publish: async () => {} };

    const customerNotifier = new InMemoryCustomerNotifier();
    const assignedResourcesStore =
        options.assignedResourcesStore ??
        (corePool
            ? new PostgresAssignedResourcesStore(corePool)
            : new InMemoryAssignedResourcesStore());

    registerCustomerRejectionHandler(localEventBus, customerNotifier);

    if (options.eventSubscriber) {
        registerTransferAssignedHandler(options.eventSubscriber, assignedResourcesStore);
    }
    let refreshClassifierCategories: () => Promise<void> = async () => {};

    const catalogModule =
        options.catalogModule ??
        (await createDefaultCatalogModule(
            bookingRepository,
            corePool,
            () => refreshClassifierCategories()
        ));

    const bookingsModule = options.bookingsModule
        ? await options.bookingsModule(catalogModule)
        : await createBookingsModule({
              repository: bookingRepository,
              preRegisteredGoods: createPreRegisteredGoodsProvider(catalogModule.catalogReader),
              crossContainerEventPublisher,
              localEventPublisher: localEventBus,
              operatorNotifier: new EventBusOperatorNotifier(localEventBus),
              isValidCategoryId: (categoryId) =>
                  catalogModule.catalogReader.categoryExists(categoryId),
              categorySnapshotProvider: createBookingCategorySnapshotProvider(
                  catalogModule.catalogReader
              ),
              surchargeResolver: createCoreCategorySurchargeResolver(catalogModule.catalogReader),
          });

    if (!options.bookingsModule) {
        refreshClassifierCategories = async () => {
            await bookingsModule.goodsClassifier.refreshCategories(
                await catalogModule.catalogReader.listCategories()
            );
        };
        await refreshClassifierCategories();
    }

    return {
        bookings: bookingsModule,
        catalog: catalogModule,
        eventBus: localEventBus,
        customerNotifier,
        assignedResourcesStore,
    };
}

async function createDefaultCatalogModule(
    bookingRepository: BookingRepository,
    corePool?: ReturnType<typeof createPgPool>,
    onCategoriesChanged?: () => Promise<void>
): Promise<CatalogModule> {
    const ruleUsageChecker = createBookingRuleUsageChecker(bookingRepository);

    if (!corePool) {
        return createCatalogModule({ ruleUsageChecker, onCategoriesChanged });
    }

    const pgCategoryRepository = new PostgresCategoryRepository(corePool);
    const existingCategories = await pgCategoryRepository.list();

    const cacheStore = await createOptionalCacheStore();

    return createCatalogModule({
        ruleUsageChecker,
        categoryRepository: pgCategoryRepository,
        categoryRuleRepository: new PostgresCategoryRuleRepository(corePool),
        companyPreRegistrationRepository: new PostgresCompanyPreRegistrationRepository(corePool),
        nextAdminCategoryId: nextAdminCategoryId(existingCategories),
        cacheStore,
        cacheTtlSeconds: resolveRedisCacheTtlSeconds(),
        onCategoriesChanged,
    });
}

function nextAdminCategoryId(categories: MoveCategory[]): number {
    const maxId = categories.reduce((max, category) => {
        const numericId = Number(category.id);
        return Number.isInteger(numericId) && numericId > max ? numericId : max;
    }, 0);
    return maxId + 1;
}
