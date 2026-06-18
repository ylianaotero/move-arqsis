import { beforeEach, describe, expect, it } from 'vitest';

import type { CompanyPreRegistrationRepository } from '../../src/application/contracts/CompanyPreRegistrationRepository';
import type { PreRegisteredGood } from '../../src/domain/CompanyPreRegistration';

export function samplePreRegisteredGood(
    overrides: Partial<PreRegisteredGood> = {}
): PreRegisteredGood {
    const now = new Date('2026-01-01T12:00:00Z');
    return {
        id: 'good-1',
        companyId: 'company-1',
        description: 'Monitor HP',
        categoryId: '56',
        value: 500,
        size: 2,
        origin: null,
        destination: null,
        createdAt: now,
        updatedAt: now,
        ...overrides,
    };
}

/**
 * Shared behavior checklist for any {@link CompanyPreRegistrationRepository} adapter.
 */
export function describeCompanyPreRegistrationRepositoryContract(
    title: string,
    createRepository: () => CompanyPreRegistrationRepository | Promise<CompanyPreRegistrationRepository>
): void {
    describe(title, () => {
        let repository: CompanyPreRegistrationRepository;

        beforeEach(async () => {
            repository = await createRepository();
        });

        it('lists an empty collection for an unknown company', async () => {
            await expect(repository.list('company-1')).resolves.toEqual({
                companyId: 'company-1',
                goods: [],
            });
        });

        it('saves a good and lists it for its company', async () => {
            const saved = samplePreRegisteredGood();
            await repository.saveGood(saved);

            await expect(repository.list('company-1')).resolves.toEqual({
                companyId: 'company-1',
                goods: [saved],
            });
        });

        it('finds a saved good by company and id', async () => {
            const saved = samplePreRegisteredGood();
            await repository.saveGood(saved);

            await expect(repository.findGood('company-1', 'good-1')).resolves.toEqual(saved);
        });

        it('returns null when the good belongs to another company', async () => {
            await repository.saveGood(samplePreRegisteredGood({ companyId: 'company-1', id: 'good-1' }));

            await expect(repository.findGood('company-2', 'good-1')).resolves.toBeNull();
        });

        it('isolates goods between companies', async () => {
            await repository.saveGood(samplePreRegisteredGood({ companyId: 'company-1', id: 'good-1' }));
            await repository.saveGood(samplePreRegisteredGood({ companyId: 'company-2', id: 'good-2' }));

            await expect(repository.list('company-1')).resolves.toMatchObject({
                goods: [expect.objectContaining({ id: 'good-1' })],
            });
            await expect(repository.list('company-2')).resolves.toMatchObject({
                goods: [expect.objectContaining({ id: 'good-2' })],
            });
        });

        it('overwrites a good saved with the same id', async () => {
            await repository.saveGood(samplePreRegisteredGood({ description: 'Monitor HP' }));
            await repository.saveGood(samplePreRegisteredGood({ description: 'Monitor Dell' }));

            await expect(repository.findGood('company-1', 'good-1')).resolves.toMatchObject({
                description: 'Monitor Dell',
            });
        });

        it('deletes an existing good and reports it', async () => {
            await repository.saveGood(samplePreRegisteredGood());

            await expect(repository.deleteGood('company-1', 'good-1')).resolves.toBe(true);
            await expect(repository.findGood('company-1', 'good-1')).resolves.toBeNull();
        });

        it('reports false when deleting a good that does not exist', async () => {
            await expect(repository.deleteGood('company-1', 'missing')).resolves.toBe(false);
        });
    });
}
