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
    /** MOVE catalog. Loaded dynamically from the CSV by default. */
    categories?: MoveCategory[];
}

export interface CatalogModule {
    manageCompanyPreRegistration: ManageCompanyPreRegistration;
    repository: CompanyPreRegistrationRepository;
    categories: MoveCategory[];
}

/**
 * Wires the catalog module for F3. It owns company pre-registration data and validates category
 * ids against the MOVE catalog loaded from CSV.
 */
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
