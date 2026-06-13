export { createCoreModule } from './bootstrap/coreModule';
export type { CoreModule, CreateCoreModuleOptions } from './bootstrap/coreModule';

export { createBookingsModule } from './bootstrap/bookingsModule';
export type { BookingsModule, CreateBookingsModuleOptions } from './bootstrap/bookingsModule';
export { createCatalogModule } from './bootstrap/catalogModule';
export type { CatalogModule, CreateCatalogModuleOptions } from './bootstrap/catalogModule';
export { createPreRegisteredGoodsProvider } from './bootstrap/preRegisteredGoodsProvider';
export { createBookingRuleUsageChecker } from './bootstrap/bookingRuleUsageChecker';

export { deriveKeywords } from './bootstrap/deriveKeywords';
export {
    buildClassificationStrategy,
    parseStrategyId,
    resolveIndividualClassificationStrategyId,
    resolveCompanyClassificationStrategyId,
    INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR,
    COMPANY_CLASSIFICATION_STRATEGY_ENV_VAR,
    DEFAULT_INDIVIDUAL_CLASSIFICATION_STRATEGY_ID,
    DEFAULT_COMPANY_CLASSIFICATION_STRATEGY_ID,
} from './bootstrap/classificationStrategy';
export type {
    ClassificationStrategyId,
    StrategyProviders,
} from './bootstrap/classificationStrategy';
export { createGoodsClassifier } from './bootstrap/goodsClassifier';
export type { CreateGoodsClassifierOptions } from './bootstrap/goodsClassifier';

export { InMemoryBookingRepository } from '@move/bookings';
export type { BookingRepository } from '@move/bookings';

export { createCoreApp } from './http/createCoreApp';
export type { CoreAppDeps } from './http/createCoreApp';
export { createCoreServer } from './createCoreServer';
