import type { Clock } from '@move/shared/application';
import type { MoveCategory } from '@move/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';

import {
    InMemoryCategoryRepository,
    InMemoryCategoryRuleRepository,
    InMemoryCompanyPreRegistrationRepository,
    ManageCategoryRules,
    MAX_CATEGORIES_WITH_RULES,
    type RuleUsageChecker,
} from '../../src';
import { CatalogConflictError, CatalogNotFoundError, CatalogValidationError } from '../../src/domain/errors';

import { createTestCatalogReader } from '../doubles/cachedCatalogReader';

const CREATED_AT = new Date('2026-01-01T12:00:00Z');
const UPDATED_AT = new Date('2026-02-02T08:30:00Z');
const CATEGORY: MoveCategory = {
    id: '56',
    nameEs: 'Monitores de Computadora',
    nameEn: 'Computer Monitors',
    description: 'monitores LED',
    source: 'csv',
};

let categoryRepository: InMemoryCategoryRepository;
let categoryRuleRepository: InMemoryCategoryRuleRepository;
let usedCategoryIds: Set<string>;
let currentTime: Date;
let useCase: ManageCategoryRules;

const clock: Clock = { now: () => currentTime };
const ruleUsageChecker: RuleUsageChecker = {
    isCategoryUsedInBookings: async (categoryId) => usedCategoryIds.has(categoryId),
};

const validInput = {
    categoryId: '56',
    requiresMonitoring: true,
    generatesAlerts: false,
    costSurchargePercent: 15,
    requiresRefrigeration: false,
    allowedVehicleTypes: [] as string[],
};

beforeEach(() => {
    categoryRepository = new InMemoryCategoryRepository([CATEGORY]);
    categoryRuleRepository = new InMemoryCategoryRuleRepository();
    usedCategoryIds = new Set<string>();
    currentTime = CREATED_AT;
    useCase = new ManageCategoryRules({
        clock,
        categoryRepository,
        categoryRuleRepository,
        ruleUsageChecker,
        catalogReader: createTestCatalogReader({
            categories: categoryRepository,
            categoryRules: categoryRuleRepository,
            preRegistration: new InMemoryCompanyPreRegistrationRepository(),
        }),
    });
});

describe('ManageCategoryRules', () => {
    it('creates a rule with timestamps on first upsert', async () => {
        const rule = await useCase.upsert(validInput);

        expect(rule).toEqual({
            categoryId: '56',
            requiresMonitoring: true,
            generatesAlerts: false,
            costSurchargePercent: 15,
            requiresRefrigeration: false,
            allowedVehicleTypes: [],
            createdAt: CREATED_AT,
            updatedAt: CREATED_AT,
        });
    });

    it('preserves createdAt and refreshes updatedAt on a second upsert', async () => {
        await useCase.upsert(validInput);
        currentTime = UPDATED_AT;

        const rule = await useCase.upsert({ ...validInput, costSurchargePercent: 30 });

        expect(rule.costSurchargePercent).toBe(30);
        expect(rule.createdAt).toEqual(CREATED_AT);
        expect(rule.updatedAt).toEqual(UPDATED_AT);
    });

    it('rejects an upsert for a category that does not exist', async () => {
        await expect(
            useCase.upsert({ ...validInput, categoryId: 'missing' })
        ).rejects.toBeInstanceOf(CatalogValidationError);
    });

    it('rejects non-boolean flags', async () => {
        await expect(
            useCase.upsert({ ...validInput, requiresMonitoring: 'yes' as unknown as boolean })
        ).rejects.toBeInstanceOf(CatalogValidationError);
    });

    it('rejects a negative cost surcharge', async () => {
        await expect(
            useCase.upsert({ ...validInput, costSurchargePercent: -5 })
        ).rejects.toBeInstanceOf(CatalogValidationError);
    });

    it('returns a rule by categoryId', async () => {
        await useCase.upsert(validInput);

        await expect(useCase.get('56')).resolves.toMatchObject({ categoryId: '56', costSurchargePercent: 15 });
    });

    it('rejects getting a rule that does not exist', async () => {
        await expect(useCase.get('56')).rejects.toBeInstanceOf(CatalogNotFoundError);
    });

    it('lists every rule', async () => {
        await useCase.upsert(validInput);

        await expect(useCase.list()).resolves.toHaveLength(1);
    });

    it('deletes a rule', async () => {
        await useCase.upsert(validInput);

        await useCase.delete('56');

        await expect(categoryRuleRepository.findByCategoryId('56')).resolves.toBeNull();
    });

    it('refuses to delete a rule whose category is already used in a booking', async () => {
        await useCase.upsert(validInput);
        usedCategoryIds.add('56');

        await expect(useCase.delete('56')).rejects.toBeInstanceOf(CatalogConflictError);
        await expect(categoryRuleRepository.findByCategoryId('56')).resolves.not.toBeNull();
    });

    it(`refuses to define rules for more than ${MAX_CATEGORIES_WITH_RULES} categories`, async () => {
        const ids = await seedManyCategories(MAX_CATEGORIES_WITH_RULES + 1);
        for (const id of ids.slice(0, MAX_CATEGORIES_WITH_RULES)) {
            await useCase.upsert({ ...validInput, categoryId: id });
        }

        const overflowId = ids[MAX_CATEGORIES_WITH_RULES]!;
        await expect(
            useCase.upsert({ ...validInput, categoryId: overflowId })
        ).rejects.toBeInstanceOf(CatalogValidationError);
        await expect(categoryRuleRepository.list()).resolves.toHaveLength(MAX_CATEGORIES_WITH_RULES);
    });

    it('still allows editing an existing rule when the limit is reached', async () => {
        const ids = await seedManyCategories(MAX_CATEGORIES_WITH_RULES);
        for (const id of ids) {
            await useCase.upsert({ ...validInput, categoryId: id });
        }

        const edited = await useCase.upsert({ ...validInput, categoryId: ids[0]!, costSurchargePercent: 99 });

        expect(edited.costSurchargePercent).toBe(99);
        await expect(categoryRuleRepository.list()).resolves.toHaveLength(MAX_CATEGORIES_WITH_RULES);
    });
});

async function seedManyCategories(count: number): Promise<string[]> {
    const ids: string[] = [];
    for (let index = 1; index <= count; index++) {
        const id = `cat-${index}`;
        await categoryRepository.save({
            id,
            nameEs: `Categoría ${index}`,
            nameEn: `Category ${index}`,
            description: '',
            source: 'admin',
        });
        ids.push(id);
    }
    return ids;
}
