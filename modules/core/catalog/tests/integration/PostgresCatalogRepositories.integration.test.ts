import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe } from 'vitest';

import { createPgPool } from '@move/shared/infrastructure';

import { PostgresCategoryRepository } from '../../src/infrastructure/PostgresCategoryRepository';
import { PostgresCategoryRuleRepository } from '../../src/infrastructure/PostgresCategoryRuleRepository';
import { PostgresCompanyPreRegistrationRepository } from '../../src/infrastructure/PostgresCompanyPreRegistrationRepository';
import { describeCategoryRepositoryContract } from '../shared/categoryRepository.contract';
import { describeCategoryRuleRepositoryContract } from '../shared/categoryRuleRepository.contract';
import { describeCompanyPreRegistrationRepositoryContract } from '../shared/companyPreRegistrationRepository.contract';

const databaseUrl = process.env.DATABASE_URL;

async function seedReferenceCategories(pool: pg.Pool): Promise<void> {
    await pool.query(
        `
        INSERT INTO categories (id, name_en, name_es, description, source)
        VALUES
            ('56', 'Computer Monitors', 'Monitores de Computadora', 'monitores LED', 'csv'),
            ('166', 'Other', 'Otro', '', 'csv')
        ON CONFLICT (id) DO NOTHING
        `
    );
}

describe.skipIf(!databaseUrl)('Postgres catalog repositories', () => {
    let pool: pg.Pool;

    beforeAll(() => {
        pool = createPgPool(databaseUrl!, 'core');
    });

    afterAll(async () => {
        await pool.end();
    });

    describe('PostgresCategoryRepository', () => {
        beforeEach(async () => {
            await pool.query('TRUNCATE categories CASCADE');
        });

        describeCategoryRepositoryContract(
            'PostgresCategoryRepository',
            () => new PostgresCategoryRepository(pool)
        );
    });

    describe('PostgresCategoryRuleRepository', () => {
        beforeEach(async () => {
            await pool.query('TRUNCATE categories CASCADE');
            await seedReferenceCategories(pool);
        });

        describeCategoryRuleRepositoryContract(
            'PostgresCategoryRuleRepository',
            () => new PostgresCategoryRuleRepository(pool)
        );
    });

    describe('PostgresCompanyPreRegistrationRepository', () => {
        beforeEach(async () => {
            await pool.query('TRUNCATE categories CASCADE');
            await seedReferenceCategories(pool);
        });

        describeCompanyPreRegistrationRepositoryContract(
            'PostgresCompanyPreRegistrationRepository',
            () => new PostgresCompanyPreRegistrationRepository(pool)
        );
    });
});
