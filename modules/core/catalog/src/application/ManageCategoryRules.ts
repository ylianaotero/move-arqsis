import type { Clock } from '@move/shared/application';
import type { CategoryRule } from '@move/shared/domain';
import { VEHICLE_TYPES } from '@move/shared/domain';

import { CatalogConflictError, CatalogNotFoundError, CatalogValidationError } from '../domain/errors';
import type { CachedCatalogReader } from '../infrastructure/CachedCatalogReader';
import type { CategoryRepository } from './contracts/CategoryRepository';
import type { CategoryRuleRepository } from './contracts/CategoryRuleRepository';
import type { RuleUsageChecker } from './contracts/RuleUsageChecker';

export interface ManageCategoryRulesDeps {
    clock: Clock;
    categoryRepository: CategoryRepository;
    categoryRuleRepository: CategoryRuleRepository;
    ruleUsageChecker: RuleUsageChecker;
    catalogReader: CachedCatalogReader;
}

export interface UpsertCategoryRuleInput {
    categoryId: string;
    requiresMonitoring: boolean;
    generatesAlerts: boolean;
    costSurchargePercent: number;
    requiresRefrigeration: boolean;
    allowedVehicleTypes: string[];
}

export const MAX_CATEGORIES_WITH_RULES = 5;

/**
 * F8: manages the per-category behavior rules (monitoring/alerts/surcharge), editable at runtime.
 * At most {@link MAX_CATEGORIES_WITH_RULES} categories can have a rule; a used rule cannot be deleted.
 */
export class ManageCategoryRules {
    constructor(private readonly deps: ManageCategoryRulesDeps) {}

    list(): Promise<CategoryRule[]> {
        return this.deps.catalogReader.listCategoryRules();
    }

    async get(categoryId: string): Promise<CategoryRule> {
        this.validateId(categoryId, 'categoryId');
        const rule = await this.deps.catalogReader.findCategoryRule(categoryId.trim());
        if (!rule) {
            throw new CatalogNotFoundError('Category rule does not exist.');
        }
        return rule;
    }

    async upsert(input: UpsertCategoryRuleInput): Promise<CategoryRule> {
        await this.validateRuleInput(input);
        const categoryId = input.categoryId.trim();

        const existing = await this.deps.categoryRuleRepository.findByCategoryId(categoryId);
        if (!existing) {
            const definedRules = await this.deps.categoryRuleRepository.list();
            if (definedRules.length >= MAX_CATEGORIES_WITH_RULES) {
                throw new CatalogValidationError([
                    `Cannot define rules for more than ${MAX_CATEGORIES_WITH_RULES} categories.`,
                ]);
            }
        }

        const now = this.deps.clock.now();
        const rule: CategoryRule = {
            categoryId,
            requiresMonitoring: input.requiresMonitoring,
            generatesAlerts: input.generatesAlerts,
            costSurchargePercent: input.costSurchargePercent,
            requiresRefrigeration: input.requiresRefrigeration,
            allowedVehicleTypes: input.allowedVehicleTypes,
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
        };

        await this.deps.categoryRuleRepository.save(rule);
        await this.deps.catalogReader.invalidateCategoryRules(categoryId);
        return rule;
    }

    async delete(categoryId: string): Promise<void> {
        this.validateId(categoryId, 'categoryId');
        const id = categoryId.trim();

        if (await this.deps.ruleUsageChecker.isCategoryUsedInBookings(id)) {
            throw new CatalogConflictError('Category rule cannot be deleted because the category is used in bookings.');
        }

        await this.deps.categoryRuleRepository.delete(id);
        await this.deps.catalogReader.invalidateCategoryRules(id);
    }

    private async validateRuleInput(input: UpsertCategoryRuleInput): Promise<void> {
        this.validateId(input.categoryId, 'categoryId');
        const errors: string[] = [];

        if (typeof input.requiresMonitoring !== 'boolean') {
            errors.push('requiresMonitoring must be a boolean.');
        }
        if (typeof input.generatesAlerts !== 'boolean') {
            errors.push('generatesAlerts must be a boolean.');
        }
        if (
            typeof input.costSurchargePercent !== 'number' ||
            !Number.isFinite(input.costSurchargePercent) ||
            input.costSurchargePercent < 0
        ) {
            errors.push('costSurchargePercent must be a non-negative number.');
        }
        if (typeof input.requiresRefrigeration !== 'boolean') {
            errors.push('requiresRefrigeration must be a boolean.');
        }
        if (!Array.isArray(input.allowedVehicleTypes)) {
            errors.push('allowedVehicleTypes must be an array.');
        } else {
            const seen = new Set<string>();
            for (const type of input.allowedVehicleTypes) {
                if (typeof type !== 'string' || !type.trim()) {
                    errors.push('allowedVehicleTypes entries must be non-empty strings.');
                    break;
                }
                if (!(VEHICLE_TYPES as readonly string[]).includes(type)) {
                    errors.push(
                        `allowedVehicleTypes must be one of: ${VEHICLE_TYPES.join(', ')}.`
                    );
                    break;
                }
                if (seen.has(type)) {
                    errors.push('allowedVehicleTypes must not contain duplicates.');
                    break;
                }
                seen.add(type);
            }
        }
        if (errors.length > 0) {
            throw new CatalogValidationError(errors);
        }

        if (!(await this.deps.catalogReader.categoryExists(input.categoryId.trim()))) {
            throw new CatalogValidationError(['categoryId does not exist in the MOVE catalog.']);
        }
    }

    private validateId(id: string, fieldName: string): void {
        if (!id?.trim()) {
            throw new CatalogValidationError([`${fieldName} is required.`]);
        }
    }
}
