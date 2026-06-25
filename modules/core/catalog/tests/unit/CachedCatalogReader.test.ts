import { beforeEach, describe, expect, it, vi } from 'vitest';

import { InMemoryCacheStore } from '@move/shared/infrastructure';

import { CachedCatalogReader } from '../../src/infrastructure/CachedCatalogReader';
import { InMemoryCategoryRepository } from '../../src/infrastructure/InMemoryCategoryRepository';
import { InMemoryCategoryRuleRepository } from '../../src/infrastructure/InMemoryCategoryRuleRepository';
import { InMemoryCompanyPreRegistrationRepository } from '../../src/infrastructure/InMemoryCompanyPreRegistrationRepository';
import type { MoveCategory } from '@move/shared/domain';

const CATEGORY: MoveCategory = {
    id: '99',
    nameEn: 'Test',
    nameEs: 'Prueba',
    description: 'desc',
    source: 'admin',
};

describe('CachedCatalogReader', () => {
    let categories: InMemoryCategoryRepository;
    let reader: CachedCatalogReader;

    beforeEach(() => {
        categories = new InMemoryCategoryRepository([CATEGORY]);
        reader = new CachedCatalogReader({
            categories,
            categoryRules: new InMemoryCategoryRuleRepository(),
            preRegistration: new InMemoryCompanyPreRegistrationRepository(),
            cache: new InMemoryCacheStore(),
            ttlSeconds: 60,
        });
    });

    it('caches category list reads (second call skips repository)', async () => {
        const listSpy = vi.spyOn(categories, 'list');

        await reader.listCategories();
        await reader.listCategories();

        expect(listSpy).toHaveBeenCalledTimes(1);
    });

    it('reloads from repository after invalidation', async () => {
        const listSpy = vi.spyOn(categories, 'list');

        await reader.listCategories();
        await reader.invalidateCategories('99');
        await reader.listCategories();

        expect(listSpy).toHaveBeenCalledTimes(2);
    });

    it('reads from repository on every call when cache is disabled', async () => {
        const direct = new CachedCatalogReader({
            categories,
            categoryRules: new InMemoryCategoryRuleRepository(),
            preRegistration: new InMemoryCompanyPreRegistrationRepository(),
        });
        const listSpy = vi.spyOn(categories, 'list');

        await direct.listCategories();
        await direct.listCategories();

        expect(listSpy).toHaveBeenCalledTimes(2);
        expect(direct.cacheEnabled).toBe(false);
    });
});
