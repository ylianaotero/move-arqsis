import {
    InMemoryCompanyPreRegistrationRepository,
    ManageCompanyPreRegistration,
    type CompanyPreRegistrationRepository,
} from '@move/catalog';
import {
    loadMoveCategoriesFromCsv,
    SystemClock,
    UuidGenerator,
} from '@move/shared/infrastructure';
import type { MoveCategory } from '@move/shared/domain';

export interface CreateCatalogModuleOptions {
    /** Loaded dynamically from the CSV */
    categories?: MoveCategory[];
}

export interface CatalogModule {
    manageCompanyPreRegistration: ManageCompanyPreRegistration;
    repository: CompanyPreRegistrationRepository;
    categories: MoveCategory[];
}

/**
 * Bootstraps the catalog module, which owns company pre-registration data */
export function createCatalogModule(options: CreateCatalogModuleOptions = {}): CatalogModule {
    const categories = options.categories ?? loadMoveCategoriesFromCsv();
    const categoryIds = new Set(categories.map((category) => category.id));
    const repository = new InMemoryCompanyPreRegistrationRepository();

    const manageCompanyPreRegistration = new ManageCompanyPreRegistration({
        clock: new SystemClock(),
        idGenerator: new UuidGenerator(),
        repository,
        isValidCategoryId: (categoryId) => categoryIds.has(categoryId),
    });

    return {
        manageCompanyPreRegistration,
        repository,
        categories,
    };
}
