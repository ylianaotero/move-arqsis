import type { CategoryRule, MoveCategory } from '@move/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';

import {
    InMemoryCategoryRepository,
    InMemoryCategoryRuleRepository,
    InMemoryCompanyPreRegistrationRepository,
    ManageCategories,
    type RuleUsageChecker,
} from '../../src';
import { CatalogConflictError, CatalogNotFoundError, CatalogValidationError } from '../../src/domain/errors';

import { createTestCatalogReader } from '../doubles/cachedCatalogReader';

const NOW = new Date('2026-01-01T12:00:00Z');
const CSV_CATEGORY: MoveCategory = {
    id: '56',
    nameEs: 'Monitores de Computadora',
    nameEn: 'Computer Monitors',
    description: 'monitores LED',
    source: 'csv',
};

let categoryRepository: InMemoryCategoryRepository;
let categoryRuleRepository: InMemoryCategoryRuleRepository;
let usedCategoryIds: Set<string>;
let sequence: number;
let useCase: ManageCategories;

const ruleUsageChecker: RuleUsageChecker = {
    isCategoryUsedInBookings: async (categoryId) => usedCategoryIds.has(categoryId),
};

beforeEach(() => {
    categoryRepository = new InMemoryCategoryRepository([CSV_CATEGORY]);
    categoryRuleRepository = new InMemoryCategoryRuleRepository();
    usedCategoryIds = new Set<string>();
    sequence = 0;
    useCase = new ManageCategories({
        idGenerator: { next: () => `cat-${++sequence}` },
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

describe('ManageCategories', () => {
    it('creates an admin category with a generated id and persists it', async () => {
        const category = await useCase.create({
            nameEs: 'Instrumentos musicales',
            nameEn: 'Musical instruments',
            description: 'guitarras y pianos',
        });

        expect(category).toEqual({
            id: 'cat-1',
            nameEs: 'Instrumentos musicales',
            nameEn: 'Musical instruments',
            description: 'guitarras y pianos',
            source: 'admin',
        });
        await expect(categoryRepository.findById('cat-1')).resolves.toEqual(category);
    });

    it('defaults description to an empty string when omitted', async () => {
        const category = await useCase.create({ nameEs: 'Equipos', nameEn: 'Equipment' });

        expect(category.description).toBe('');
    });

    it('rejects creating a category without names', async () => {
        await expect(useCase.create({ nameEs: '', nameEn: '' })).rejects.toBeInstanceOf(
            CatalogValidationError
        );
    });

    it('lists every category (CSV and admin)', async () => {
        await useCase.create({ nameEs: 'Equipos', nameEn: 'Equipment' });

        const categories = await useCase.list();

        expect(categories.map((category) => category.id)).toEqual(['56', 'cat-1']);
    });

    it('returns a category by id', async () => {
        await expect(useCase.get('56')).resolves.toMatchObject({ id: '56', source: 'csv' });
    });

    it('rejects getting a category that does not exist', async () => {
        await expect(useCase.get('missing')).rejects.toBeInstanceOf(CatalogNotFoundError);
    });

    it('updates an admin category', async () => {
        const created = await useCase.create({ nameEs: 'Equipos', nameEn: 'Equipment' });

        const updated = await useCase.update({
            categoryId: created.id,
            nameEs: 'Equipos médicos',
            nameEn: 'Medical equipment',
            description: '',
        });

        expect(updated).toMatchObject({
            id: created.id,
            nameEs: 'Equipos médicos',
            nameEn: 'Medical equipment',
            description: '',
            source: 'admin',
        });
    });

    it('refuses to update a CSV category (read-only)', async () => {
        await expect(
            useCase.update({ categoryId: '56', nameEs: 'Otro', nameEn: 'Other' })
        ).rejects.toBeInstanceOf(CatalogValidationError);
    });

    it('rejects updating a category that does not exist', async () => {
        await expect(
            useCase.update({ categoryId: 'missing', nameEs: 'Otro', nameEn: 'Other' })
        ).rejects.toBeInstanceOf(CatalogNotFoundError);
    });

    it('deletes an admin category and cascades its rule', async () => {
        const created = await useCase.create({ nameEs: 'Equipos', nameEn: 'Equipment' });
        const rule: CategoryRule = {
            categoryId: created.id,
            requiresMonitoring: true,
            generatesAlerts: false,
            costSurchargePercent: 10,
            createdAt: NOW,
            updatedAt: NOW,
        };
        await categoryRuleRepository.save(rule);

        await useCase.delete(created.id);

        await expect(categoryRepository.findById(created.id)).resolves.toBeNull();
        await expect(categoryRuleRepository.findByCategoryId(created.id)).resolves.toBeNull();
    });

    it('refuses to delete an admin category already used in a booking', async () => {
        const created = await useCase.create({ nameEs: 'Equipos', nameEn: 'Equipment' });
        usedCategoryIds.add(created.id);

        await expect(useCase.delete(created.id)).rejects.toBeInstanceOf(CatalogConflictError);
        await expect(categoryRepository.findById(created.id)).resolves.not.toBeNull();
    });

    it('refuses to delete a CSV category', async () => {
        await expect(useCase.delete('56')).rejects.toBeInstanceOf(CatalogValidationError);
    });

    it('rejects deleting a category that does not exist', async () => {
        await expect(useCase.delete('missing')).rejects.toBeInstanceOf(CatalogNotFoundError);
    });

    it('invokes onCategoriesChanged after create, update and delete', async () => {
        let changeCount = 0;
        useCase = new ManageCategories({
            idGenerator: { next: () => `cat-${++sequence}` },
            categoryRepository,
            categoryRuleRepository,
            ruleUsageChecker,
            catalogReader: createTestCatalogReader({
                categories: categoryRepository,
                categoryRules: categoryRuleRepository,
                preRegistration: new InMemoryCompanyPreRegistrationRepository(),
            }),
            onCategoriesChanged: async () => {
                changeCount += 1;
            },
        });

        const created = await useCase.create({ nameEs: 'Equipos', nameEn: 'Equipment' });
        expect(changeCount).toBe(1);

        await useCase.update({
            categoryId: created.id,
            nameEs: 'Equipos médicos',
            nameEn: 'Medical equipment',
        });
        expect(changeCount).toBe(2);

        await useCase.delete(created.id);
        expect(changeCount).toBe(3);
    });
});
