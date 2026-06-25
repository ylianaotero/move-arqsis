import {
    EventBusOperatorNotifier,
    InMemoryAssignedResourcesStore,
    InMemoryBookingRepository,
    InMemoryCustomerNotifier,
    PostgresAssignedResourcesStore,
    PostgresBookingRepository,
    type AssignedResourcesStore,
    type BookingRepository,
    type FrequentCustomerRanking,
} from '@move/bookings';
import {
    PostgresCategoryRepository,
    PostgresCategoryRuleRepository,
    PostgresCompanyPreRegistrationRepository,
} from '@move/catalog';
import type { MoveCategory } from '@move/shared/domain';
import type { EventBus, EventPublisher, EventSubscriber } from '@move/shared/application';
import {
    createOptionalCacheStore,
    createPgPool,
    InMemoryEventBus,
    ObservedEventPublisher,
    RabbitMqEventPublisher,
    registerDomainEventObserver,
    resolveRabbitMqUrl,
    resolveRedisCacheTtlSeconds,
    type ServiceObservability,
} from '@move/shared/infrastructure';

import { HttpPaymentServiceClient } from '../infrastructure/http/HttpPaymentServiceClient';
import { createBookingCategorySnapshotProvider } from './bookingCategorySnapshotProvider';
import { createCoreCategorySurchargeResolver } from './coreCategorySurchargeResolver';
import { createBookingsModule, type BookingsModule } from './bookingsModule';
import { createCatalogModule, type CatalogModule } from './catalogModule';
import { createPreRegisteredGoodsProvider } from './preRegisteredGoodsProvider';
import { createBookingRuleUsageChecker } from './bookingRuleUsageChecker';
import { createFrequentCustomerRankingWiring } from './frequentCustomerRanking';
import { createPrometheusCompanyBookingObserver } from './prometheusCompanyBookingObserver';
import { registerCustomerRejectionHandler } from './customerRejectionHandler';
import { registerTransferAssignedHandler } from './transferAssignedHandler';
import { registerPaymentUpdatedHandler } from './PaymentUpdatedSubscriber';
import { ObservedLlmProvider } from '../infrastructure/ObservedLlmProvider';
import { OllamaLlmProvider } from '@move/filters';

export interface CreateCoreModuleOptions {
    catalogModule?: CatalogModule;
    bookingsModule?: (catalogModule: CatalogModule) => BookingsModule | Promise<BookingsModule>;
    /** When set (or via `DATABASE_URL` env), wires Postgres adapters for bookings + catalog. */
    databaseUrl?: string;
    /** Cross-container events consumed by core (e.g. transfers.assigned via RabbitMQ). */
    eventSubscriber?: EventSubscriber;
    crossContainerEventPublisher?: any;
    assignedResourcesStore?: AssignedResourcesStore;
    paymentsUrl?: string;
    observability?: ServiceObservability;
}

export interface CoreModule {
    bookings: BookingsModule;
    catalog: CatalogModule;
    eventBus: EventBus;
    customerNotifier: InMemoryCustomerNotifier;
    assignedResourcesStore: AssignedResourcesStore;
    frequentCustomerRanking: FrequentCustomerRanking;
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
        if (options.observability) {
            options.observability.logger.error({ topic, err: error }, 'event handler failed');
        } else {
            console.error(`Event handler failed for ${topic}`, error);
        }
    });

    if (options.observability) {
        registerDomainEventObserver(localEventBus, options.observability.logger, options.observability.metrics);
    }

    const rabbitMqUrl = resolveRabbitMqUrl();
    const rabbitPublisher = rabbitMqUrl ? new RabbitMqEventPublisher(rabbitMqUrl) : undefined;
    const crossContainerEventPublisher: EventPublisher =
        options.crossContainerEventPublisher ??
        (rabbitPublisher
            ? options.observability
                ? new ObservedEventPublisher(
                      rabbitPublisher,
                      options.observability.logger,
                      options.observability.metrics
                  )
                : rabbitPublisher
            : { publish: async () => {} });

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
    const cacheStore = corePool ? await createOptionalCacheStore() : undefined;

    const catalogModule =
        options.catalogModule ??
        (await createDefaultCatalogModule(
            bookingRepository,
            corePool,
            () => refreshClassifierCategories(),
            cacheStore
        ));

    const { ranking: frequentCustomerRanking } = await createFrequentCustomerRankingWiring({
        pool: corePool,
        cache: cacheStore,
        catalogReader: catalogModule.catalogReader,
        metrics: options.observability?.metrics,
    });

    const companyBookingObserver = options.observability
        ? createPrometheusCompanyBookingObserver(options.observability.metrics)
        : undefined;

    const bookingsModule = options.bookingsModule
        ? await options.bookingsModule(catalogModule)
        : await createBookingsModule({
              repository: bookingRepository,
              preRegisteredGoods: createPreRegisteredGoodsProvider(catalogModule.catalogReader),
              crossContainerEventPublisher,
              localEventPublisher: localEventBus,
              operatorNotifier: new EventBusOperatorNotifier(localEventBus),
              frequentCustomerRanking,
              companyBookingObserver,
              providers: options.observability
                  ? {
                        llmProvider: new ObservedLlmProvider(
                            new OllamaLlmProvider(),
                            options.observability.logger,
                            options.observability.metrics
                        ),
                    }
                  : undefined,
              isValidCategoryId: (categoryId) =>
                  catalogModule.catalogReader.categoryExists(categoryId),
              categorySnapshotProvider: createBookingCategorySnapshotProvider(
                  catalogModule.catalogReader
              ),
              surchargeResolver: createCoreCategorySurchargeResolver(catalogModule.catalogReader),
              paymentClient: new HttpPaymentServiceClient(
                  options.paymentsUrl ?? process.env.PAYMENTS_URL ?? 'http://payments:3300'
              ),
          });

    if (!options.bookingsModule) {
        refreshClassifierCategories = async () => {
            await bookingsModule.goodsClassifier.refreshCategories(
                await catalogModule.catalogReader.listCategories()
            );
        };
        await refreshClassifierCategories();
    }

    if (options.eventSubscriber) {
        // Now that catalogModule is guaranteed to exist, re-register or actually we should register here!
        // Wait, registering handlers twice or passing wrong dependency. Let's fix it by only registering here!
        registerPaymentUpdatedHandler(
            options.eventSubscriber,
            bookingRepository,
            crossContainerEventPublisher,
            createBookingCategorySnapshotProvider(catalogModule.catalogReader)
        );
    }

    return {
        bookings: bookingsModule,
        catalog: catalogModule,
        eventBus: localEventBus,
        customerNotifier,
        assignedResourcesStore,
        frequentCustomerRanking,
    };
}

async function createDefaultCatalogModule(
    bookingRepository: BookingRepository,
    corePool?: ReturnType<typeof createPgPool>,
    onCategoriesChanged?: () => Promise<void>,
    cacheStore?: Awaited<ReturnType<typeof createOptionalCacheStore>>
): Promise<CatalogModule> {
    const ruleUsageChecker = createBookingRuleUsageChecker(bookingRepository);

    if (!corePool) {
        return createCatalogModule({ ruleUsageChecker, onCategoriesChanged });
    }

    const pgCategoryRepository = new PostgresCategoryRepository(corePool);
    const existingCategories = await pgCategoryRepository.list();

    const resolvedCacheStore = cacheStore ?? (await createOptionalCacheStore());

    return createCatalogModule({
        ruleUsageChecker,
        categoryRepository: pgCategoryRepository,
        categoryRuleRepository: new PostgresCategoryRuleRepository(corePool),
        companyPreRegistrationRepository: new PostgresCompanyPreRegistrationRepository(corePool),
        nextAdminCategoryId: nextAdminCategoryId(existingCategories),
        cacheStore: resolvedCacheStore,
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
