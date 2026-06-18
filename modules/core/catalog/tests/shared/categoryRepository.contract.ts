import { beforeEach, describe, expect, it } from 'vitest';

import type { MoveCategory } from '@move/shared/domain';

import type { CategoryRepository } from '../../src/application/contracts/CategoryRepository';

export const CSV_CATEGORY: MoveCategory = {
    id: '56',
    nameEs: 'Monitores de Computadora',
    nameEn: 'Computer Monitors',
    description: 'monitores LED',
    source: 'csv',
};

/**
 * Shared behavior checklist for any {@link CategoryRepository} adapter.
 */
export function describeCategoryRepositoryContract(
    title: string,
    createRepository: () => CategoryRepository | Promise<CategoryRepository>
): void {
    describe(title, () => {
        let repository: CategoryRepository;

        beforeEach(async () => {
            repository = await createRepository();
        });

        it('persists source csv on save', async () => {
            await repository.save(CSV_CATEGORY);

            await expect(repository.findById('56')).resolves.toMatchObject({ source: 'csv' });
        });

        it('preserves insertion order with CSV categories first', async () => {
            await repository.save(CSV_CATEGORY);
            await repository.save({
                id: 'cat-1',
                nameEs: 'Equipos',
                nameEn: 'Equipment',
                description: '',
                source: 'admin',
            });

            const ids = (await repository.list()).map((category) => category.id);

            expect(ids).toEqual(['56', 'cat-1']);
        });

        it('finds a category by id and reports existence', async () => {
            await repository.save(CSV_CATEGORY);

            await expect(repository.findById('56')).resolves.toMatchObject({ id: '56' });
            await expect(repository.findById('missing')).resolves.toBeNull();
            await expect(repository.exists('56')).resolves.toBe(true);
            await expect(repository.exists('missing')).resolves.toBe(false);
        });

        it('upserts a category on save', async () => {
            await repository.save(CSV_CATEGORY);
            await repository.save({ ...CSV_CATEGORY, nameEs: 'Pantallas' });

            await expect(repository.findById('56')).resolves.toMatchObject({ nameEs: 'Pantallas' });
            await expect(repository.list()).resolves.toHaveLength(1);
        });

        it('reports whether a delete removed something', async () => {
            await repository.save(CSV_CATEGORY);

            await expect(repository.delete('56')).resolves.toBe(true);
            await expect(repository.delete('56')).resolves.toBe(false);
            await expect(repository.list()).resolves.toEqual([]);
        });
    });
}
