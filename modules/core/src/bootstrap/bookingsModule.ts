import {
    CreateIndividualBooking,
    CreateCompanyBooking,
    QueryBookings,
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
    /** Bus para notificar al operador (F4.1 → F19) y publicar bookings.created / bookings.rejected. */
    eventPublisher?: EventPublisher;
    /** Valida que las categorías asignadas por el operador existan (inyectado desde catalog). */
    isValidCategoryId?: (categoryId: string) => Promise<boolean>;
}

export interface BookingsModule {
    createIndividualBooking: CreateIndividualBooking;
    createCompanyBooking: CreateCompanyBooking;
    queryBookings: QueryBookings;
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
    const operatorNotifier: OperatorNotifier = options.eventPublisher
        ? new EventBusOperatorNotifier(options.eventPublisher)
        : new InMemoryOperatorNotifier();

    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();
    const queryBookings = new QueryBookings({ repository });

    const createIndividualBooking = new CreateIndividualBooking({
        clock,
        idGenerator,
        classifier: individualClassifier,
        repository,
        operatorNotifier,
    });

    const createCompanyBooking = new CreateCompanyBooking({
        clock,
        idGenerator,
        preRegisteredGoods: options.preRegisteredGoods,
        classifier: companyClassifier,
        repository,
        operatorNotifier,
    });

    const classifyBookingByOperator = new ClassifyBookingByOperator({
        repository,
        categoryValidator: {
            isValidCategoryId:
                options.isValidCategoryId ?? (async () => true),
        },
        eventPublisher: options.eventPublisher ?? {
            publish: async () => {},
        },
    });

    const rejectBookingByOperator = new RejectBookingByOperator({
        repository,
        eventPublisher: options.eventPublisher ?? {
            publish: async () => {},
        },
    });

    return {
        createIndividualBooking,
        createCompanyBooking,
        queryBookings,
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