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

    it('PostgresCategoryRuleRepository saves and finds a rule', async () => {
        const repository = new PostgresCategoryRuleRepository(pool);
        const rule = sampleCategoryRule('56');

        await repository.save(rule);

        await expect(repository.findByCategoryId('56')).resolves.toMatchObject({
            categoryId: '56',
            costSurchargePercent: 10,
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
});
