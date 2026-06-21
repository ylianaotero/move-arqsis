export {
    type CompanyPreRegistration,
    type PreRegisteredGood,
} from './domain/CompanyPreRegistration';
export { CatalogValidationError, CatalogNotFoundError, CatalogConflictError } from './domain/errors';

export type { CompanyPreRegistrationRepository } from './application/contracts/CompanyPreRegistrationRepository';
export type { CategoryRepository } from './application/contracts/CategoryRepository';
export type { CategoryRuleRepository } from './application/contracts/CategoryRuleRepository';
export type { RuleUsageChecker } from './application/contracts/RuleUsageChecker';

export { ManageCompanyPreRegistration } from './application/ManageCompanyPreRegistration';
export type {
    ManageCompanyPreRegistrationDeps,
    RegisterGoodInput,
    UpdateGoodInput,
} from './application/ManageCompanyPreRegistration';

export { ManageCategories } from './application/ManageCategories';
export type {
    ManageCategoriesDeps,
    CreateCategoryInput,
    UpdateCategoryInput,
} from './application/ManageCategories';

export { ManageCategoryRules, MAX_CATEGORIES_WITH_RULES } from './application/ManageCategoryRules';
export type {
    ManageCategoryRulesDeps,
    UpsertCategoryRuleInput,
} from './application/ManageCategoryRules';

export { InMemoryCompanyPreRegistrationRepository } from './infrastructure/InMemoryCompanyPreRegistrationRepository';
export { InMemoryCategoryRepository } from './infrastructure/InMemoryCategoryRepository';
export { InMemoryCategoryRuleRepository } from './infrastructure/InMemoryCategoryRuleRepository';
export { PostgresCompanyPreRegistrationRepository } from './infrastructure/PostgresCompanyPreRegistrationRepository';
export { PostgresCategoryRepository } from './infrastructure/PostgresCategoryRepository';
export { PostgresCategoryRuleRepository } from './infrastructure/PostgresCategoryRuleRepository';
export { CachedCatalogReader } from './infrastructure/CachedCatalogReader';
export type { CachedCatalogReaderDeps } from './infrastructure/CachedCatalogReader';
