import {
    CreateIndividualBooking,
    CreateCompanyBooking,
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
    resolveClassificationStrategyId,
    type ClassificationStrategyId,
    type StrategyProviders,
} from './classificationStrategy';

export interface CreateBookingsModuleOptions {
    /** Loaded dynamically from the CSV */
    categories?: MoveCategory[];
    /** Classification strategy. Resolved from env variable */
    strategyId?: ClassificationStrategyId;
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
    operatorNotifier: InMemoryOperatorNotifier;
    repository: BookingRepository;
    strategyId: ClassificationStrategyId;
    categories: MoveCategory[];
    categoriesCount: number;
}

/**
 * Loads the MOVE catalog, builds the classifier with the strategy chosen dynamically (env var)
 * and injects all dependencies of the {@link CreateIndividualBooking} and {@link CreateCompanyBooking} use cases
 */
export async function createBookingsModule(
    options: CreateBookingsModuleOptions
): Promise<BookingsModule> {
    const categories = options.categories ?? loadMoveCategoriesFromCsv();
    const strategyId = options.strategyId ?? resolveClassificationStrategyId(options.env);

    const classifier = await createGoodsClassifier(categories, {
        strategyId,
        providers: options.providers,
        env: options.env,
    });

    const repository = new InMemoryBookingRepository();
    const operatorNotifier = new InMemoryOperatorNotifier();
    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();

    const createIndividualBooking = new CreateIndividualBooking({
        clock,
        idGenerator,
        classifier,
        repository,
        operatorNotifier,
        eventPublisher: options.eventPublisher,
    });

    const createCompanyBooking = new CreateCompanyBooking({
        clock,
        idGenerator,
        preRegisteredGoods: options.preRegisteredGoods,
        classifier,
        repository,
        operatorNotifier,
        eventPublisher: options.eventPublisher,
    });

    return {
        createIndividualBooking,
        createCompanyBooking,
        operatorNotifier,
        repository,
        strategyId,
        categories,
        categoriesCount: categories.length,
    };
}
