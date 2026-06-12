import {
    CreateIndividualBooking,
    CreateCompanyBooking,
    QueryBookings,
    InMemoryOperatorNotifier,
    InMemoryBookingRepository,
    type BookingRepository,
    type PreRegisteredGoodsProvider,
} from '@move/bookings';
import {
    loadMoveCategoriesFromCsv,
    SystemClock,
    UuidGenerator,
} from '@move/shared/infrastructure';
import type { EventPublisher } from '@move/shared/application';
import type { MoveCategory } from '@move/shared/domain';

import { createGoodsClassifier } from './goodsClassifier';
import {
    resolveCompanyClassificationStrategyId,
    resolveIndividualClassificationStrategyId,
    type ClassificationStrategyId,
    type StrategyProviders,
} from './classificationStrategy';

export interface CreateBookingsModuleOptions {
    /** Loaded dynamically from the CSV */
    categories?: MoveCategory[];
    /** Strategy for individual bookings (F4.1). Defaults to the env var (semantic). */
    individualStrategyId?: ClassificationStrategyId;
    /** Strategy for company bookings (F4.2). Defaults to the env var (keyword). */
    companyStrategyId?: ClassificationStrategyId;
    providers?: StrategyProviders;
    env?: NodeJS.ProcessEnv;
    /** Adapter to read pre-registered goods from the catalog */
    preRegisteredGoods: PreRegisteredGoodsProvider;
    /** Bus used to publish BOOKING_CREATED (consumed by the catalog projection and observability) */
    eventPublisher: EventPublisher;
}

export interface BookingsModule {
    createIndividualBooking: CreateIndividualBooking;
    createCompanyBooking: CreateCompanyBooking;
    queryBookings: QueryBookings;
    operatorNotifier: InMemoryOperatorNotifier;
    repository: BookingRepository;
    /** Strategy resolved for individual bookings (F4.1). */
    individualStrategyId: ClassificationStrategyId;
    /** Strategy resolved for company bookings (F4.2). */
    companyStrategyId: ClassificationStrategyId;
    categories: MoveCategory[];
    categoriesCount: number;
}

/**
 * Loads the MOVE catalog and builds a classifier per use case: individual bookings (F4.1) and
 * company bookings (F4.2) can run different strategies (resolved per env var), since their latency
 * vs precision trade-offs differ (R1/R10). Injects all dependencies of the use cases.
 */
export async function createBookingsModule(
    options: CreateBookingsModuleOptions
): Promise<BookingsModule> {
    const categories = options.categories ?? loadMoveCategoriesFromCsv();
    const individualStrategyId =
        options.individualStrategyId ?? resolveIndividualClassificationStrategyId(options.env);
    const companyStrategyId =
        options.companyStrategyId ?? resolveCompanyClassificationStrategyId(options.env);

    const individualClassifier = await createGoodsClassifier(categories, {
        strategyId: individualStrategyId,
        providers: options.providers,
    });
    // Reuse the same classifier when both use cases share the strategy, avoiding a redundant
    // (and potentially expensive, e.g. semantic) build.
    const companyClassifier =
        companyStrategyId === individualStrategyId
            ? individualClassifier
            : await createGoodsClassifier(categories, {
                  strategyId: companyStrategyId,
                  providers: options.providers,
              });

    const repository = new InMemoryBookingRepository();
    const operatorNotifier = new InMemoryOperatorNotifier();
    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();
    const queryBookings = new QueryBookings({ repository });

    const createIndividualBooking = new CreateIndividualBooking({
        clock,
        idGenerator,
        classifier: individualClassifier,
        repository,
        operatorNotifier,
        eventPublisher: options.eventPublisher,
    });

    const createCompanyBooking = new CreateCompanyBooking({
        clock,
        idGenerator,
        preRegisteredGoods: options.preRegisteredGoods,
        classifier: companyClassifier,
        repository,
        operatorNotifier,
        eventPublisher: options.eventPublisher,
    });

    return {
        createIndividualBooking,
        createCompanyBooking,
        queryBookings,
        operatorNotifier,
        repository,
        individualStrategyId,
        companyStrategyId,
        categories,
        categoriesCount: categories.length,
    };
}
