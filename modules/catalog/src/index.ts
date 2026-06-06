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

export { InMemoryCompanyPreRegistrationRepository } from './infrastructure/InMemoryCompanyPreRegistrationRepository';
