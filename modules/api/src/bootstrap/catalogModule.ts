import {
    createCategoryUsageProjectionHandler,
    createRuleUsageChecker,
    InMemoryCategoryRepository,
    InMemoryCategoryRuleRepository,
    InMemoryCategoryUsage,
    InMemoryCompanyPreRegistrationRepository,
    ManageCategories,
    ManageCategoryRules,
    ManageCompanyPreRegistration,
    type CategoryRepository,
    type CompanyPreRegistrationRepository,
} from '@move/catalog';
import type { DomainEvent } from '@move/shared/application';
import {
    loadMoveCategoriesFromCsv,
    SequentialNumericIdGenerator,
    SystemClock,
    UuidGenerator,
} from '@move/shared/infrastructure';
import type { BookingCreatedPayload, MoveCategory } from '@move/shared/domain';

export interface CreateCatalogModuleOptions {
    /** Loaded dynamically from the CSV when omitted; CSV categories are seeded as `source: 'csv'`. */
    categories?: MoveCategory[];
}

export interface CatalogModule {
    manageCompanyPreRegistration: ManageCompanyPreRegistration;
    manageCategories: ManageCategories;
    manageCategoryRules: ManageCategoryRules;
    companyPreRegistrationRepository: CompanyPreRegistrationRepository;
    categoryRepository: CategoryRepository;
    onBookingCreated: (event: DomainEvent<BookingCreatedPayload>) => Promise<void>;
}

/**
 * Bootstraps the catalog module: company pre-registration (F3) and the mutable categories/rules
 * catalog (F8). The integrity guard is built on a local read model fed by booking events rather
 * than querying the bookings module directly, keeping the dependency at the integration edge.
 */
export function createCatalogModule(options: CreateCatalogModuleOptions = {}): CatalogModule {
    const seedCategories = options.categories ?? loadMoveCategoriesFromCsv();
    const clock = new SystemClock();

    const companyPreRegistrationRepository = new InMemoryCompanyPreRegistrationRepository();
    const categoryRepository = new InMemoryCategoryRepository(seedCategories);
    const categoryRuleRepository = new InMemoryCategoryRuleRepository();

    const categoryUsage = new InMemoryCategoryUsage();
    const ruleUsageChecker = createRuleUsageChecker(categoryUsage);

    const manageCompanyPreRegistration = new ManageCompanyPreRegistration({
        clock,
        idGenerator: new UuidGenerator(),
        repository: companyPreRegistrationRepository,
        isValidCategoryId: (categoryId) => categoryRepository.exists(categoryId),
    });

    const manageCategories = new ManageCategories({
        idGenerator: new SequentialNumericIdGenerator(nextCategoryId(seedCategories)),
        categoryRepository,
        categoryRuleRepository,
        ruleUsageChecker,
    });

    const manageCategoryRules = new ManageCategoryRules({
        clock,
        categoryRepository,
        categoryRuleRepository,
        ruleUsageChecker,
    });

    return {
        manageCompanyPreRegistration,
        manageCategories,
        manageCategoryRules,
        companyPreRegistrationRepository,
        categoryRepository,
        onBookingCreated: createCategoryUsageProjectionHandler(categoryUsage),
    };
}

/** First id free above the highest numeric category id seeded from the CSV. */
function nextCategoryId(categories: MoveCategory[]): number {
    const maxId = categories.reduce((max, category) => {
        const numericId = Number(category.id);
        return Number.isInteger(numericId) && numericId > max ? numericId : max;
    }, 0);
    return maxId + 1;
}
