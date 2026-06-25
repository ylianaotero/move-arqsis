import {
    CreateIndividualBooking,
    CreateCompanyBooking,
    QueryBookings,
    ClassifyBookingByOperator,
    RejectBookingByOperator,
    QuoteBooking,
    EventBusOperatorNotifier,
    InMemoryOperatorNotifier,
    InMemoryBookingRepository,
    type BookingCategorySnapshotProvider,
    type CategorySurchargeResolver,
    type BookingRepository,
    type GoodsClassifier,
    type PreRegisteredGoodsProvider,
    type OperatorNotifier,
    ProcessBookingPayment,
    type PaymentServiceClient,
    type FrequentCustomerRanking,
    type CompanyBookingObserver,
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
    resolveIndividualClassificationStrategyId,
    type ClassificationStrategyId,
    type StrategyProviders,
} from './classificationStrategy';

export interface CreateBookingsModuleOptions {
    categories?: MoveCategory[];
    individualStrategyId?: ClassificationStrategyId;
    providers?: StrategyProviders;
    env?: NodeJS.ProcessEnv;
    preRegisteredGoods: PreRegisteredGoodsProvider;
    repository?: BookingRepository;
    /** Publica bookings.created hacia otros contenedores (RabbitMQ cuando aplica). */
    crossContainerEventPublisher?: EventPublisher;
    /** Publica bookings.rejected al bus local in-process (correo al cliente). */
    localEventPublisher?: EventPublisher;
    /** Notifica al operador en F4.1; debe usar solo el bus local. */
    operatorNotifier?: OperatorNotifier;
    /** Valida que las categorías asignadas por el operador existan (inyectado desde catalog). */
    isValidCategoryId?: (categoryId: string) => Promise<boolean>;
    /** Resolves F8 category snapshots when publishing bookings.created. */
    categorySnapshotProvider?: BookingCategorySnapshotProvider;
    /** Resolves F8 cost surcharges for F5 quoting. */
    surchargeResolver?: CategorySurchargeResolver;
    paymentClient: PaymentServiceClient;
    /** R1: weekly enterprise customer ranking (top-N frequent tier). */
    frequentCustomerRanking?: FrequentCustomerRanking;
    companyBookingObserver?: CompanyBookingObserver;
}

export interface BookingsModule {
    createIndividualBooking: CreateIndividualBooking;
    createCompanyBooking: CreateCompanyBooking;
    queryBookings: QueryBookings;
    classifyBookingByOperator: ClassifyBookingByOperator;
    rejectBookingByOperator: RejectBookingByOperator;
    processBookingPayment: ProcessBookingPayment;
    operatorNotifier: OperatorNotifier;
    repository: BookingRepository;
    goodsClassifier: GoodsClassifier;
    individualStrategyId: ClassificationStrategyId;
    categories: MoveCategory[];
    categoriesCount: number;
    frequentCustomerRanking?: FrequentCustomerRanking;
}

export async function createBookingsModule(
    options: CreateBookingsModuleOptions
): Promise<BookingsModule> {
    const categories = options.categories ?? loadMoveCategoriesFromCsv();
    const individualStrategyId =
        options.individualStrategyId ?? resolveIndividualClassificationStrategyId(options.env);

    const individualClassifier = await createGoodsClassifier(categories, {
        strategyId: individualStrategyId,
        providers: options.providers,
    });

    const repository = options.repository ?? new InMemoryBookingRepository();
    const noopPublisher: EventPublisher = { publish: async () => {} };
    const crossContainerEventPublisher = options.crossContainerEventPublisher ?? noopPublisher;
    const localEventPublisher = options.localEventPublisher ?? noopPublisher;
    const operatorNotifier: OperatorNotifier =
        options.operatorNotifier ??
        (options.localEventPublisher
            ? new EventBusOperatorNotifier(options.localEventPublisher)
            : new InMemoryOperatorNotifier());

    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();
    const queryBookings = new QueryBookings({ repository });
    const categorySnapshotProvider =
        options.categorySnapshotProvider ?? noopBookingCategorySnapshotProvider();
    const surchargeResolver = options.surchargeResolver ?? noopCategorySurchargeResolver();
    const quoteBooking = new QuoteBooking({ repository, surchargeResolver });

    const createIndividualBooking = new CreateIndividualBooking({
        clock,
        idGenerator,
        classifier: individualClassifier,
        repository,
        operatorNotifier,
        eventPublisher: crossContainerEventPublisher,
        categorySnapshotProvider,
        quoteBooking,
    });

    const createCompanyBooking = new CreateCompanyBooking({
        clock,
        idGenerator,
        preRegisteredGoods: options.preRegisteredGoods,
        repository,
        eventPublisher: crossContainerEventPublisher,
        categorySnapshotProvider,
        quoteBooking,
        frequentCustomerRanking: options.frequentCustomerRanking,
        companyBookingObserver: options.companyBookingObserver,
    });

    const classifyBookingByOperator = new ClassifyBookingByOperator({
        repository,
        categoryValidator: {
            isValidCategoryId:
                options.isValidCategoryId ?? (async () => true),
        },
        eventPublisher: crossContainerEventPublisher,
        categorySnapshotProvider,
        quoteBooking,
    });

    const rejectBookingByOperator = new RejectBookingByOperator({
        repository,
        eventPublisher: localEventPublisher,
    });

    const processBookingPayment = new ProcessBookingPayment({
        repository,
        paymentClient: options.paymentClient,
    });

    return {
        createIndividualBooking,
        createCompanyBooking,
        queryBookings,
        classifyBookingByOperator,
        rejectBookingByOperator,
        processBookingPayment,
        operatorNotifier,
        repository,
        goodsClassifier: individualClassifier,
        individualStrategyId,
        categories,
        categoriesCount: categories.length,
        frequentCustomerRanking: options.frequentCustomerRanking,
    };
}

function noopCategorySurchargeResolver(): CategorySurchargeResolver {
    return {
        maxSurchargePercentForCategoryIds: async () => 0,
    };
}

function noopBookingCategorySnapshotProvider(): BookingCategorySnapshotProvider {
    return {
        snapshotsForCategoryIds: async (categoryIds) =>
            categoryIds.map((categoryId) => ({
                categoryId,
                requiresRefrigeration: false,
                allowedVehicleTypes: [],
                generatesAlerts: false,
            })),
    };
}