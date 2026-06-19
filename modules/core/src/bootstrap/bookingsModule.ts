import {
    CreateIndividualBooking,
    CreateCompanyBooking,
    QueryBookings,
    QueryBookingsPendingClassification,
    ClassifyBookingByOperator,
    RejectBookingByOperator,
    EventBusOperatorNotifier,
    InMemoryOperatorNotifier,
    InMemoryBookingRepository,
    type BookingRepository,
    type PreRegisteredGoodsProvider,
    type OperatorNotifier,
} from '@move/bookings';
import type { EventPublisher } from '@move/shared/application';
import {
    loadMoveCategoriesFromCsv,
    SystemClock,
    UuidGenerator,
} from '@move/shared/infrastructure';
import type { MoveCategory } from '@move/shared/domain';

import { createGoodsClassifier } from './goodsClassifier';
import {
    resolveCompanyClassificationStrategyId,
    resolveIndividualClassificationStrategyId,
    type ClassificationStrategyId,
    type StrategyProviders,
} from './classificationStrategy';

export interface CreateBookingsModuleOptions {
    categories?: MoveCategory[];
    individualStrategyId?: ClassificationStrategyId;
    companyStrategyId?: ClassificationStrategyId;
    providers?: StrategyProviders;
    env?: NodeJS.ProcessEnv;
    preRegisteredGoods: PreRegisteredGoodsProvider;
    repository?: BookingRepository;
    /** Publica bookings.created / bookings.rejected (local + Rabbit cuando aplique). */
    eventPublisher?: EventPublisher;
    /** Notifica al operador en F4.1; debe usar solo el bus local in-process. */
    operatorNotifier?: OperatorNotifier;
    /** Valida que las categorías asignadas por el operador existan (inyectado desde catalog). */
    isValidCategoryId?: (categoryId: string) => Promise<boolean>;
}

export interface BookingsModule {
    createIndividualBooking: CreateIndividualBooking;
    createCompanyBooking: CreateCompanyBooking;
    queryBookings: QueryBookings;
    queryPendingClassification: QueryBookingsPendingClassification;
    classifyBookingByOperator: ClassifyBookingByOperator;
    rejectBookingByOperator: RejectBookingByOperator;
    operatorNotifier: OperatorNotifier;
    repository: BookingRepository;
    individualStrategyId: ClassificationStrategyId;
    companyStrategyId: ClassificationStrategyId;
    categories: MoveCategory[];
    categoriesCount: number;
}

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
    const companyClassifier =
        companyStrategyId === individualStrategyId
            ? individualClassifier
            : await createGoodsClassifier(categories, {
                  strategyId: companyStrategyId,
                  providers: options.providers,
              });

    const repository = options.repository ?? new InMemoryBookingRepository();
    const eventPublisher = options.eventPublisher ?? { publish: async () => {} };
    const operatorNotifier: OperatorNotifier =
        options.operatorNotifier ??
        (options.eventPublisher
            ? new EventBusOperatorNotifier(options.eventPublisher)
            : new InMemoryOperatorNotifier());

    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();
    const queryBookings = new QueryBookings({ repository });
    const queryPendingClassification = new QueryBookingsPendingClassification({ repository });

    const createIndividualBooking = new CreateIndividualBooking({
        clock,
        idGenerator,
        classifier: individualClassifier,
        repository,
        operatorNotifier,
        eventPublisher,
    });

    const createCompanyBooking = new CreateCompanyBooking({
        clock,
        idGenerator,
        preRegisteredGoods: options.preRegisteredGoods,
        classifier: companyClassifier,
        repository,
        operatorNotifier,
        eventPublisher,
    });

    const classifyBookingByOperator = new ClassifyBookingByOperator({
        repository,
        categoryValidator: {
            isValidCategoryId:
                options.isValidCategoryId ?? (async () => true),
        },
        eventPublisher,
    });

    const rejectBookingByOperator = new RejectBookingByOperator({
        repository,
        eventPublisher,
    });

    return {
        createIndividualBooking,
        createCompanyBooking,
        queryBookings,
        queryPendingClassification,
        classifyBookingByOperator,
        rejectBookingByOperator,
        operatorNotifier,
        repository,
        individualStrategyId,
        companyStrategyId,
        categories,
        categoriesCount: categories.length,
    };
}