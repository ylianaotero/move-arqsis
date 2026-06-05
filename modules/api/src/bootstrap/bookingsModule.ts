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
import type { MoveCategory } from '@move/shared/domain';

import { createGoodsClassifier } from './goodsClassifier';
import {
    resolveClassificationStrategyId,
    type ClassificationStrategyId,
    type StrategyProviders,
} from './classificationStrategy';

export interface CreateBookingsModuleOptions {
    /** MOVE catalog. Loaded dynamically from the CSV by default. */
    categories?: MoveCategory[];
    /** Classification strategy. Resolved from the environment variable by default. */
    strategyId?: ClassificationStrategyId;
    providers?: StrategyProviders;
    env?: NodeJS.ProcessEnv;
    /**
     * Source of the company's pre-registered goods (F3), required to enable company bookings (F4.2).
     * When omitted, only individual bookings (F4.1) are available.
     */
    preRegisteredGoods?: PreRegisteredGoodsProvider;
}

export interface BookingsModule {
    createIndividualBooking: CreateIndividualBooking;
    /** Available only when a {@link PreRegisteredGoodsProvider} is wired (F4.2). */
    createCompanyBooking?: CreateCompanyBooking;
    operatorNotifier: InMemoryOperatorNotifier;
    repository: BookingRepository;
    strategyId: ClassificationStrategyId;
    categories: MoveCategory[];
    categoriesCount: number;
}

/**
 * Wires the bookings module (F4.1): loads the MOVE catalog, builds the classifier
 * with the strategy chosen dynamically (env var) and injects all dependencies of the
 * {@link CreateIndividualBooking} use case. The in-memory repository and notifier implementations
 * are replaceable without touching the use case.
 */
export async function createBookingsModule(
    options: CreateBookingsModuleOptions = {}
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
    });

    const categoryIds = new Set(categories.map((category) => category.id));
    const createCompanyBooking = options.preRegisteredGoods
        ? new CreateCompanyBooking({
              clock,
              idGenerator,
              preRegisteredGoods: options.preRegisteredGoods,
              repository,
              isValidCategoryId: (categoryId) => categoryIds.has(categoryId),
          })
        : undefined;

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
