import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { PostgresCategoryRepository } from '../../src/infrastructure/PostgresCategoryRepository';
import { PostgresCategoryRuleRepository } from '../../src/infrastructure/PostgresCategoryRuleRepository';
import { PostgresCompanyPreRegistrationRepository } from '../../src/infrastructure/PostgresCompanyPreRegistrationRepository';
import { sampleCategoryRule } from '../shared/categoryRuleRepository.contract';
import { samplePreRegisteredGood } from '../shared/companyPreRegistrationRepository.contract';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Postgres catalog repositories', () => {
    let pool: pg.Pool;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'core');
    });

    afterAll(async () => {
        await pool.end();
    });

    it('PostgresCategoryRepository lists seeded categories and reads one by id', async () => {
        const repository = new PostgresCategoryRepository(pool);
        const categories = await repository.list();

        expect(categories.length).toBeGreaterThanOrEqual(248);
        await expect(repository.findById('56')).resolves.toMatchObject({
            id: '56',
            source: 'csv',
        });
    });

    it('PostgresCategoryRepository saves and deletes an admin category', async () => {
        const repository = new PostgresCategoryRepository(pool);
        const suffix = Date.now();
        const category = {
            id: `integration-admin-category-${suffix}`,
            nameEs: 'Categoría de prueba',
            nameEn: 'Test category',
            description: 'integration test',
            source: 'admin' as const,
        };

        await repository.save(category);

        await expect(repository.findById(category.id)).resolves.toMatchObject(category);
        await expect(repository.delete(category.id)).resolves.toBe(true);
        await expect(repository.findById(category.id)).resolves.toBeNull();
    });

    it('PostgresCategoryRuleRepository saves and finds a rule', async () => {
        const repository = new PostgresCategoryRuleRepository(pool);
        const rule = sampleCategoryRule('56');

        await repository.save(rule);

        await expect(repository.findByCategoryId('56')).resolves.toMatchObject({
            categoryId: '56',
            costSurchargePercent: 10,
        });
    });

    it('PostgresCategoryRuleRepository upserts a rule', async () => {
        const repository = new PostgresCategoryRuleRepository(pool);

        await repository.save(sampleCategoryRule('56', { costSurchargePercent: 10 }));
        await repository.save(sampleCategoryRule('56', { costSurchargePercent: 25 }));

        await expect(repository.findByCategoryId('56')).resolves.toMatchObject({
            costSurchargePercent: 25,
        });
    });

    it('PostgresCompanyPreRegistrationRepository saves and finds a good', async () => {
        const repository = new PostgresCompanyPreRegistrationRepository(pool);
        const suffix = Date.now();
        const good = samplePreRegisteredGood({
            id: `integration-good-${suffix}`,
            companyId: `integration-company-${suffix}`,
        });

        await repository.saveGood(good);

        await expect(repository.findGood(good.companyId, good.id)).resolves.toEqual(good);
    });

    it('PostgresCompanyPreRegistrationRepository lists goods by company', async () => {
        const repository = new PostgresCompanyPreRegistrationRepository(pool);
        const suffix = Date.now();
        const companyId = `integration-company-list-${suffix}`;
        const good = samplePreRegisteredGood({
            id: `integration-good-list-${suffix}`,
            companyId,
        });

        await repository.saveGood(good);

        await expect(repository.list(companyId)).resolves.toEqual({
            companyId,
            goods: [good],
        });
    });
});
