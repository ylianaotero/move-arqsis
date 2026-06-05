export {
    type CompanyPreRegistration,
    type PreRegisteredGood,
} from './domain/CompanyPreRegistration';
export { CatalogValidationError, CatalogNotFoundError } from './domain/errors';

export type { CompanyPreRegistrationRepository } from './application/contracts/CompanyPreRegistrationRepository';

export { ManageCompanyPreRegistration } from './application/ManageCompanyPreRegistration';
export type {
    ManageCompanyPreRegistrationDeps,
    RegisterGoodInput,
    UpdateGoodInput,
} from './application/ManageCompanyPreRegistration';

export { InMemoryCompanyPreRegistrationRepository } from './infrastructure/InMemoryCompanyPreRegistrationRepository';
