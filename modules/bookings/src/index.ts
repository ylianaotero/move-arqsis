export type { GoodInput, Good } from './domain/Good';
export { createGood } from './domain/Good';
export {
    BookingStatus,
    allGoodsClassified,
    inferBookingCategoryFromGoods,
} from './domain/Booking';
export type { Booking } from './domain/Booking';
export { BookingValidationError } from './domain/errors';

export type { Clock } from './application/ports/Clock';
export type { IdGenerator } from './application/ports/IdGenerator';
export type { GoodsClassifier, GoodsClassification } from './application/ports/GoodsClassifier';
export type { OperatorNotifier } from './application/ports/OperatorNotifier';
export type { BookingRepository } from './application/ports/BookingRepository';

export { CreateIndividualBooking } from './application/CreateIndividualBooking';
export type {
    CreateIndividualBookingInput,
    CreateIndividualBookingDeps,
} from './application/CreateIndividualBooking';

export { SystemClock } from './infrastructure/SystemClock';
export { UuidGenerator } from './infrastructure/UuidGenerator';
export { InMemoryBookingRepository } from './infrastructure/InMemoryBookingRepository';
export { InMemoryOperatorNotifier } from './infrastructure/InMemoryOperatorNotifier';
export type { OperatorNotification } from './infrastructure/InMemoryOperatorNotifier';
export { PipelineGoodsClassifier } from './infrastructure/PipelineGoodsClassifier';
