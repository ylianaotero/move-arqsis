import { beforeEach, describe, expect, it } from 'vitest';

import {
    InMemoryCategoryRepository,
    InMemoryCategoryRuleRepository,
    InMemoryCompanyPreRegistrationRepository,
    ManageCompanyPreRegistration,
} from '../../src';
import { CatalogNotFoundError, CatalogValidationError } from '../../src/domain/errors';
import { createFakeClock } from '../doubles/fakeClock';

import { createTestCatalogReader } from '../doubles/cachedCatalogReader';

const NOW = new Date('2026-01-01T12:00:00Z');

let repository: InMemoryCompanyPreRegistrationRepository;
let sequence: number;
let useCase: ManageCompanyPreRegistration;

beforeEach(() => {
    repository = new InMemoryCompanyPreRegistrationRepository();
    sequence = 0;
    useCase = new ManageCompanyPreRegistration({
        clock: createFakeClock(NOW),
        idGenerator: { next: () => `id-${++sequence}` },
        repository,
        catalogReader: createTestCatalogReader({
            categories: new InMemoryCategoryRepository(),
            categoryRules: new InMemoryCategoryRuleRepository(),
            preRegistration: repository,
        }),
        isValidCategoryId: (categoryId) => ['56', '166'].includes(categoryId),
    });
});

describe('ManageCompanyPreRegistration', () => {
    it('pre-registers a good with category, value, size and optional origin/destination', async () => {
        const good = await useCase.registerGood({
            companyId: 'company-1',
            description: 'Monitor HP 24 pulgadas',
            categoryId: '56',
            value: 500,
            size: 2,
            origin: 'Depósito central',
            destination: 'Pocitos',
        });

        expect(good).toMatchObject({
            id: 'id-1',
            companyId: 'company-1',
            description: 'Monitor HP 24 pulgadas',
            categoryId: '56',
            value: 500,
            size: 2,
            origin: 'Depósito central',
            destination: 'Pocitos',
            createdAt: NOW,
            updatedAt: NOW,
        });
        await expect(useCase.list('company-1')).resolves.toMatchObject({ goods: [good] });
    });

    it('leaves value, size, origin and destination as null when not provided', async () => {
        const good = await useCase.registerGood({
            companyId: 'company-1',
            description: 'Quiero trasladar un monitor y una silla',
            categoryId: '56',
        });

        expect(good.value).toBeNull();
        expect(good.size).toBeNull();
        expect(good.origin).toBeNull();
        expect(good.destination).toBeNull();
    });

    it('rejects a negative value', async () => {
        await expect(
            useCase.registerGood({
                companyId: 'company-1',
                description: 'Monitor',
                categoryId: '56',
                value: -1,
            })
        ).rejects.toBeInstanceOf(CatalogValidationError);
    });

    it('updates and deletes an existing pre-registered good', async () => {
        const good = await useCase.registerGood({
            companyId: 'company-1',
            description: 'Monitor HP',
            categoryId: '56',
        });

        const updated = await useCase.updateGood({
            companyId: 'company-1',
            goodId: good.id,
            description: 'Silla de oficina',
            categoryId: '166',
            origin: 'Centro',
        });

        expect(updated.description).toBe('Silla de oficina');
        expect(updated.categoryId).toBe('166');
        expect(updated.origin).toBe('Centro');
        expect(updated.destination).toBeNull();

        await useCase.deleteGood('company-1', good.id);
        await expect(useCase.list('company-1')).resolves.toMatchObject({ goods: [] });
    });

    it('rejects an unknown MOVE category', async () => {
        await expect(
            useCase.registerGood({
                companyId: 'company-1',
                description: 'Algo frecuente',
                categoryId: 'does-not-exist',
            })
        ).rejects.toBeInstanceOf(CatalogValidationError);
    });

    it('returns a pre-registered good by id', async () => {
        const created = await useCase.registerGood({
            companyId: 'company-1',
            description: 'Monitor HP',
            categoryId: '56',
        });

        await expect(useCase.getGood('company-1', created.id)).resolves.toMatchObject({
            id: created.id,
            description: 'Monitor HP',
        });
    });

    it('rejects get/update/delete when the good does not exist', async () => {
        await expect(useCase.getGood('company-1', 'missing')).rejects.toBeInstanceOf(CatalogNotFoundError);
        await expect(
            useCase.updateGood({
                companyId: 'company-1',
                goodId: 'missing',
                description: 'Monitor',
                categoryId: '56',
            })
        ).rejects.toBeInstanceOf(CatalogNotFoundError);
        await expect(useCase.deleteGood('company-1', 'missing')).rejects.toBeInstanceOf(
            CatalogNotFoundError
        );
    });
});
