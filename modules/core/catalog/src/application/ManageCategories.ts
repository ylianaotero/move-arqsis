import type { IdGenerator } from '@move/shared/application';
import type { MoveCategory } from '@move/shared/domain';

import { CatalogConflictError, CatalogNotFoundError, CatalogValidationError } from '../domain/errors';
import type { CachedCatalogReader } from '../infrastructure/CachedCatalogReader';
import type { CategoryRepository } from './contracts/CategoryRepository';
import type { CategoryRuleRepository } from './contracts/CategoryRuleRepository';
import type { RuleUsageChecker } from './contracts/RuleUsageChecker';

export interface ManageCategoriesDeps {
    idGenerator: IdGenerator;
    categoryRepository: CategoryRepository;
    categoryRuleRepository: CategoryRuleRepository;
    ruleUsageChecker: RuleUsageChecker;
    /** Lecturas cache-aside (Redis → Postgres). Escrituras usan `categoryRepository`. */
    catalogReader: CachedCatalogReader;
    /** Optional hook invoked after the category catalog mutates (create/update/delete). */
    onCategoriesChanged?: () => Promise<void>;
}

export interface CreateCategoryInput {
    nameEs: string;
    nameEn: string;
    description?: string;
}

export interface UpdateCategoryInput extends CreateCategoryInput {
    categoryId: string;
}

/**
 * F8: manages the mutable MOVE category catalog. CSV categories are read-only; admin categories
 * support full CRUD, and deleting one is refused once it has been used in a booking.
 */
export class ManageCategories {
    constructor(private readonly deps: ManageCategoriesDeps) {}

    list(): Promise<MoveCategory[]> {
        return this.deps.catalogReader.listCategories();
    }

    async get(categoryId: string): Promise<MoveCategory> {
        this.validateId(categoryId, 'categoryId');
        const category = await this.deps.catalogReader.findCategoryById(categoryId.trim());
        if (!category) {
            throw new CatalogNotFoundError('Category does not exist.');
        }
        return category;
    }

    async create(input: CreateCategoryInput): Promise<MoveCategory> {
        this.validateCategoryInput(input);
        const category: MoveCategory = {
            id: this.deps.idGenerator.next(),
            nameEs: input.nameEs.trim(),
            nameEn: input.nameEn.trim(),
            description: input.description?.trim() ?? '',
            source: 'admin',
        };
        await this.deps.categoryRepository.save(category);
        await this.deps.catalogReader.invalidateCategories(category.id);
        await this.deps.onCategoriesChanged?.();
        return category;
    }

    async update(input: UpdateCategoryInput): Promise<MoveCategory> {
        this.validateId(input.categoryId, 'categoryId');
        this.validateCategoryInput(input);

        const category = await this.findEditableAdminCategory(input.categoryId.trim());
        category.nameEs = input.nameEs.trim();
        category.nameEn = input.nameEn.trim();
        category.description = input.description?.trim() ?? '';
        await this.deps.categoryRepository.save(category);
        await this.deps.catalogReader.invalidateCategories(category.id);
        await this.deps.onCategoriesChanged?.();
        return category;
    }

    async delete(categoryId: string): Promise<void> {
        this.validateId(categoryId, 'categoryId');
        const id = categoryId.trim();

        await this.findEditableAdminCategory(id);

        if (await this.deps.ruleUsageChecker.isCategoryUsedInBookings(id)) {
            throw new CatalogConflictError('Category cannot be deleted because it is used in bookings.');
        }

        await this.deps.categoryRuleRepository.delete(id);
        await this.deps.categoryRepository.delete(id);
        await this.deps.catalogReader.invalidateCategories(id);
        await this.deps.catalogReader.invalidateCategoryRules(id);
        await this.deps.onCategoriesChanged?.();
    }

    private async findEditableAdminCategory(id: string): Promise<MoveCategory> {
        const category = await this.deps.categoryRepository.findById(id);
        if (!category) {
            throw new CatalogNotFoundError('Category does not exist.');
        }
        if (category.source === 'csv') {
            throw new CatalogValidationError(['CSV categories are read-only and cannot be modified.']);
        }
        return category;
    }

    private validateCategoryInput(input: CreateCategoryInput): void {
        const errors: string[] = [];
        if (!input.nameEs?.trim()) {
            errors.push('nameEs is required.');
        }
        if (!input.nameEn?.trim()) {
            errors.push('nameEn is required.');
        }
        if (errors.length > 0) {
            throw new CatalogValidationError(errors);
        }
    }

    private validateId(id: string, fieldName: string): void {
        if (!id?.trim()) {
            throw new CatalogValidationError([`${fieldName} is required.`]);
        }
    }
}
