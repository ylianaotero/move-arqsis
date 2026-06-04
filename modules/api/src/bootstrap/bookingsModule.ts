import {
    CreateIndividualBooking,
    InMemoryOperatorNotifier,
    InMemoryBookingRepository,
    type BookingRepository,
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
}

export interface BookingsModule {
    createIndividualBooking: CreateIndividualBooking;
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

    const createIndividualBooking = new CreateIndividualBooking({
        clock: new SystemClock(),
        idGenerator: new UuidGenerator(),
        classifier,
        repository,
        operatorNotifier,
    });

    return {
        createIndividualBooking,
        operatorNotifier,
        repository,
        strategyId,
        categories,
        categoriesCount: categories.length,
    };
}
