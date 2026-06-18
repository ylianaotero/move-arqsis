import { describe, expect, it } from 'vitest';

import { InMemoryCategoryRepository } from '../../src/infrastructure/InMemoryCategoryRepository';
import { CSV_CATEGORY, describeCategoryRepositoryContract } from '../shared/categoryRepository.contract';

describeCategoryRepositoryContract(
    'InMemoryCategoryRepository',
    () => new InMemoryCategoryRepository()
);

describe('InMemoryCategoryRepository constructor seed', () => {
    it('defaults missing source to csv when seeded via constructor', async () => {
        const repository = new InMemoryCategoryRepository([
            { ...CSV_CATEGORY, source: undefined },
        ]);

        await expect(repository.list()).resolves.toEqual([{ ...CSV_CATEGORY, source: 'csv' }]);
    });
});
