import {
    InMemoryCategoryRepository,
    InMemoryCategoryRuleRepository,
    InMemoryCompanyPreRegistrationRepository,
    InMemoryVehicleRepository,
    ManageCategories,
    ManageCategoryRules,
    ManageCompanyPreRegistration,
    ManageVehicles,
    CachedCatalogReader,
    type CategoryRepository,
    type CategoryRuleRepository,
    type CompanyPreRegistrationRepository,
    type RuleUsageChecker,
    type VehicleRepository,
} from '@move/catalog';
import type { CacheStore } from '@move/shared/application';
import {
    loadMoveCategoriesFromCsv,
    SequentialNumericIdGenerator,
    SystemClock,
    UuidGenerator,
} from '@move/shared/infrastructure';
import type { MoveCategory } from '@move/shared/domain';

export interface CreateCatalogModuleOptions {
    /** Loaded dynamically from the CSV when omitted; ignored when `categoryRepository` is injected. */
    categories?: MoveCategory[];
    /** F8 integrity guard: tells whether a category was already used in a booking. */
    ruleUsageChecker: RuleUsageChecker;
    categoryRepository?: CategoryRepository;
    categoryRuleRepository?: CategoryRuleRepository;
    companyPreRegistrationRepository?: CompanyPreRegistrationRepository;
    /** First free admin category id; required when using Postgres (categories already in DB). */
    nextAdminCategoryId?: number;
    /** Redis u otro backend; si no se pasa, las lecturas van directo a Postgres/InMemory. */
    cacheStore?: CacheStore;
    cacheTtlSeconds?: number;
    /** Invoked after F8 category mutations; wired from the composition root. */
    onCategoriesChanged?: () => Promise<void>;
}

export interface CatalogModule {
    manageCompanyPreRegistration: ManageCompanyPreRegistration;
    manageCategories: ManageCategories;
    manageCategoryRules: ManageCategoryRules;
    manageVehicles: ManageVehicles;
    companyPreRegistrationRepository: CompanyPreRegistrationRepository;
    categoryRepository: CategoryRepository;
    categoryRuleRepository: CategoryRuleRepository;
    vehicleRepository: VehicleRepository;
    catalogReader: CachedCatalogReader;
}

/**
 * Bootstraps the catalog module: company pre-registration (F3), the mutable categories/rules
 * catalog (F8), and the vehicle catalog (F10). The F8 delete guard queries bookings directly
 * through the injected {@link RuleUsageChecker}, so there is no duplicated usage projection
 * to keep in sync.
 */
export function createCatalogModule(options: CreateCatalogModuleOptions): CatalogModule {
    const usesExternalCategoryRepository = options.categoryRepository !== undefined;
    const seedCategories = usesExternalCategoryRepository
        ? []
        : (options.categories ?? loadMoveCategoriesFromCsv());
    const clock = new SystemClock();
    const vehicleRepository = new InMemoryVehicleRepository();
    const companyPreRegistrationRepository =
        options.companyPreRegistrationRepository ?? new InMemoryCompanyPreRegistrationRepository();
    const categoryRepository =
        options.categoryRepository ?? new InMemoryCategoryRepository(seedCategories);
    const categoryRuleRepository =
        options.categoryRuleRepository ?? new InMemoryCategoryRuleRepository();

    const catalogReader = new CachedCatalogReader({
        categories: categoryRepository,
        categoryRules: categoryRuleRepository,
        preRegistration: companyPreRegistrationRepository,
        cache: options.cacheStore,
        ttlSeconds: options.cacheTtlSeconds,
    });

    const manageCompanyPreRegistration = new ManageCompanyPreRegistration({
        clock,
        idGenerator: new UuidGenerator(),
        repository: companyPreRegistrationRepository,
        catalogReader,
        isValidCategoryId: (categoryId) => catalogReader.categoryExists(categoryId),
    });

    const manageCategories = new ManageCategories({
        idGenerator: new SequentialNumericIdGenerator(
            options.nextAdminCategoryId ?? nextCategoryId(seedCategories)
        ),
        categoryRepository,
        categoryRuleRepository,
        ruleUsageChecker: options.ruleUsageChecker,
        catalogReader,
        onCategoriesChanged: options.onCategoriesChanged,
    });

    const manageCategoryRules = new ManageCategoryRules({
        clock,
        categoryRepository,
        categoryRuleRepository,
        ruleUsageChecker: options.ruleUsageChecker,
        catalogReader,
    });

    const manageVehicles = new ManageVehicles({
        clock,
        idGenerator: new UuidGenerator(),
        vehicleRepository,
    });

    return {
        manageCompanyPreRegistration,
        manageCategories,
        manageCategoryRules,
        manageVehicles,
        companyPreRegistrationRepository,
        categoryRepository,
        categoryRuleRepository,
        vehicleRepository,
        catalogReader,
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
