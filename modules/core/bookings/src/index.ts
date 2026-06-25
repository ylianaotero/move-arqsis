export type { GoodInput, Good } from './domain/Good';
export { createGood, createPreClassifiedGood } from './domain/Good';
export {
    BookingStatus,
    allGoodsClassified,
    inferBookingCategoryFromGoods,
    markAsPaid,
} from './domain/Booking';
export type { Booking } from './domain/Booking';
export {
    BookingNotFoundError,
    BookingValidationError,
    BookingStateConflictError,
} from './domain/errors';

export type { GoodsClassifier, GoodsClassification } from './application/ports/GoodsClassifier';
export type { OperatorNotifier } from './application/ports/OperatorNotifier';
export type { BookingQueryFilter, BookingQueryPage, BookingRepository, BookingListItem } from './application/ports/BookingRepository';
export type {
    PreRegisteredGoodsProvider,
    PreRegisteredCatalogGood,
} from './application/ports/PreRegisteredGoodsProvider';
export type { BookingCategorySnapshotProvider } from './application/ports/BookingCategorySnapshotProvider';
export type { MoveCategoryValidator } from './application/ports/MoveCategoryValidator';
export type { CustomerNotifier } from './application/ports/CustomerNotifier';
export type {
    AssignedResources,
    AssignedResourcesStore,
} from './application/ports/AssignedResourcesStore';

export { CreateIndividualBooking } from './application/CreateIndividualBooking';
export type {
    CreateIndividualBookingInput,
    CreateIndividualBookingDeps,
} from './application/CreateIndividualBooking';
export { CreateCompanyBooking } from './application/CreateCompanyBooking';
export type {
    CreateCompanyBookingInput,
    CreateCompanyBookingDeps,
} from './application/CreateCompanyBooking';
export { QueryBookings } from './application/QueryBookings';
export type { QueryBookingsDeps } from './application/QueryBookings';

export { ClassifyBookingByOperator } from './application/ClassifyBookingByOperator';
export type {
    ClassifyBookingByOperatorInput,
    ClassifyBookingByOperatorDeps,
    GoodClassificationAssignment,
} from './application/ClassifyBookingByOperator';
export { RejectBookingByOperator } from './application/RejectBookingByOperator';
export type {
    RejectBookingByOperatorInput,
    RejectBookingByOperatorDeps,
} from './application/RejectBookingByOperator';
export { QuoteBooking } from './application/QuoteBooking';
export type { QuoteBookingDeps } from './application/QuoteBooking';
export { ProcessBookingPayment } from './application/ProcessBookingPayment';
export type {
    ProcessBookingPaymentInput,
    ProcessBookingPaymentDeps,
} from './application/ProcessBookingPayment';
export { publishBookingReadyForTransfer } from './application/publishBookingReadyForTransfer';
export type {
    PaymentServiceClient,
    ProcessPaymentInput,
    ProcessPaymentResponse,
} from './application/ports/PaymentServiceClient';
export type { CategorySurchargeResolver } from './application/ports/CategorySurchargeResolver';
export type { FrequentCustomerRanking } from './application/ports/FrequentCustomerRanking';
export type {
    CompanyBookingObserver,
    CompanyBookingTier,
} from './application/ports/CompanyBookingObserver';
export {
    parseGeoLocation,
    validateGeoLocation,
    validateDistinctGeoLocations,
} from './domain/geoValidation';
export { calculateTransferCost } from './domain/calculateTransferCost';
export { PRICE_PER_METER } from './domain/pricingConstants';

export { InMemoryBookingRepository } from './infrastructure/InMemoryBookingRepository';
export { PostgresBookingRepository } from './infrastructure/PostgresBookingRepository';
export { InMemoryAssignedResourcesStore } from './infrastructure/InMemoryAssignedResourcesStore';
export { PostgresAssignedResourcesStore } from './infrastructure/PostgresAssignedResourcesStore';
export { InMemoryOperatorNotifier } from './infrastructure/InMemoryOperatorNotifier';
export type { OperatorNotification } from './infrastructure/InMemoryOperatorNotifier';
export { PipelineGoodsClassifier } from './infrastructure/PipelineGoodsClassifier';
export { EventBusOperatorNotifier } from './infrastructure/EventBusOperatorNotifier';
export { InMemoryCustomerNotifier } from './infrastructure/InMemoryCustomerNotifier';
export type { CustomerEmailRecord } from './infrastructure/InMemoryCustomerNotifier';
export { InMemoryFrequentCustomerRanking } from './infrastructure/InMemoryFrequentCustomerRanking';
export {
    FrequentCustomerRankingService,
    createFrequentCustomerRanking,
} from './infrastructure/FrequentCustomerRankingService';
export type {
    FrequentCustomerRankingServiceDeps,
    FrequentCustomerRankingLifecycle,
} from './infrastructure/FrequentCustomerRankingService';
export {
    resolveRankingConfig,
    DEFAULT_TOP_FREQUENT_CUSTOMERS_LIMIT,
    DEFAULT_RANKING_WINDOW_DAYS,
    DEFAULT_RANKING_REFRESH_INTERVAL_MS,
} from './infrastructure/rankingConfig';
export type { RankingConfig } from './infrastructure/rankingConfig';
