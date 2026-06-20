import { CachedCatalogReader } from '../../src/infrastructure/CachedCatalogReader';
import type { CategoryRepository } from '../../src/application/contracts/CategoryRepository';
import type { CategoryRuleRepository } from '../../src/application/contracts/CategoryRuleRepository';
import type { CompanyPreRegistrationRepository } from '../../src/application/contracts/CompanyPreRegistrationRepository';

export function createTestCatalogReader(deps: {
    categories: CategoryRepository;
    categoryRules: CategoryRuleRepository;
    preRegistration: CompanyPreRegistrationRepository;
}): CachedCatalogReader {
    return new CachedCatalogReader(deps);
}
