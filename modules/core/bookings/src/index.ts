export type { GoodInput, Good } from './domain/Good';
export { createGood, createPreClassifiedGood } from './domain/Good';
export {
    BookingStatus,
    allGoodsClassified,
    inferBookingCategoryFromGoods,
} from './domain/Booking';
export type { Booking } from './domain/Booking';
export { BookingNotFoundError, BookingValidationError } from './domain/errors';

export type { GoodsClassifier, GoodsClassification } from './application/ports/GoodsClassifier';
export type { OperatorNotifier } from './application/ports/OperatorNotifier';
export type { BookingQueryFilter, BookingRepository } from './application/ports/BookingRepository';
export type { UsedCategoryMarker } from './application/ports/UsedCategoryMarker';
export type {
    PreRegisteredGoodsProvider,
    PreRegisteredCompanyGood,
} from './application/ports/PreRegisteredGoodsProvider';

export { CreateIndividualBooking } from './application/CreateIndividualBooking';
export type {
    CreateIndividualBookingInput,
    CreateIndividualBookingDeps,
} from './application/CreateIndividualBooking';
export { CreateCompanyBooking } from './application/CreateCompanyBooking';
export type {
    CreateCompanyBookingInput,
    CreateCompanyBookingDeps,
    CompanyBookingGoodInput,
    PreRegisteredCompanyBookingGoodInput,
    TypedCompanyBookingGoodInput,
} from './application/CreateCompanyBooking';
export { QueryBookings } from './application/QueryBookings';
export type { QueryBookingsDeps } from './application/QueryBookings';

export { InMemoryBookingRepository } from './infrastructure/InMemoryBookingRepository';
export { InMemoryOperatorNotifier } from './infrastructure/InMemoryOperatorNotifier';
export type { OperatorNotification } from './infrastructure/InMemoryOperatorNotifier';
export { PipelineGoodsClassifier } from './infrastructure/PipelineGoodsClassifier';
