import type { Clock, IdGenerator } from '@move/shared/application';

import type { CompanyPreRegistration, PreRegisteredGood } from '../domain/CompanyPreRegistration';
import { CatalogNotFoundError, CatalogValidationError } from '../domain/errors';
import type { CachedCatalogReader } from '../infrastructure/CachedCatalogReader';
import type { CompanyPreRegistrationRepository } from './contracts/CompanyPreRegistrationRepository';

export interface ManageCompanyPreRegistrationDeps {
    clock: Clock;
    idGenerator: IdGenerator;
    repository: CompanyPreRegistrationRepository;
    catalogReader: CachedCatalogReader;
    isValidCategoryId: (categoryId: string) => boolean | Promise<boolean>;
}

export interface RegisterGoodInput {
    userId: string;
    description: string;
    categoryId: string;
    value?: number;
    size?: number;
    origin?: string;
    destination?: string;
}

export interface UpdateGoodInput extends RegisterGoodInput {
    goodId: string;
}

/**
 * F3: company users pre-register their frequent goods (category + optional origin/destination).
 * F4.2 reuses this data to create company bookings without running text classification.
 */
export class ManageCompanyPreRegistration {
    constructor(private readonly deps: ManageCompanyPreRegistrationDeps) {}

    list(userId: string): Promise<CompanyPreRegistration> {
        this.validateUserId(userId);
        return this.deps.catalogReader.listPreRegistration(userId.trim());
    }

    async getGood(userId: string, goodId: string): Promise<PreRegisteredGood> {
        this.validateUserId(userId);
        this.validateId(goodId, 'goodId');
        const good = await this.deps.catalogReader.findPreRegisteredGood(userId.trim(), goodId);
        if (!good) {
            throw new CatalogNotFoundError('Pre-registered good does not exist.');
        }
        return good;
    }

    async registerGood(input: RegisterGoodInput): Promise<PreRegisteredGood> {
        await this.validateGoodInput(input);
        const now = this.deps.clock.now();
        const good: PreRegisteredGood = {
            id: this.deps.idGenerator.next(),
            userId: input.userId.trim(),
            description: input.description.trim(),
            categoryId: input.categoryId.trim(),
            value: normalizeOptionalNumber(input.value),
            size: normalizeOptionalNumber(input.size),
            origin: normalizeOptional(input.origin),
            destination: normalizeOptional(input.destination),
            createdAt: now,
            updatedAt: now,
        };

        await this.deps.repository.saveGood(good);
        await this.deps.catalogReader.invalidatePreRegistration(good.userId, good.id);
        return good;
    }

    async updateGood(input: UpdateGoodInput): Promise<PreRegisteredGood> {
        await this.validateGoodInput(input);
        this.validateId(input.goodId, 'goodId');

        const good = await this.deps.repository.findGood(input.userId.trim(), input.goodId);
        if (!good) {
            throw new CatalogNotFoundError('Pre-registered good does not exist.');
        }

        good.description = input.description.trim();
        good.categoryId = input.categoryId.trim();
        good.value = normalizeOptionalNumber(input.value);
        good.size = normalizeOptionalNumber(input.size);
        good.origin = normalizeOptional(input.origin);
        good.destination = normalizeOptional(input.destination);
        good.updatedAt = this.deps.clock.now();
        await this.deps.repository.saveGood(good);
        await this.deps.catalogReader.invalidatePreRegistration(good.userId, good.id);
        return good;
    }

    async deleteGood(userId: string, goodId: string): Promise<void> {
        this.validateUserId(userId);
        this.validateId(goodId, 'goodId');
        const deleted = await this.deps.repository.deleteGood(userId.trim(), goodId);
        if (!deleted) {
            throw new CatalogNotFoundError('Pre-registered good does not exist.');
        }
        await this.deps.catalogReader.invalidatePreRegistration(userId.trim(), goodId);
    }

    private async validateGoodInput(input: RegisterGoodInput): Promise<void> {
        const errors: string[] = [];
        if (!input.userId?.trim()) {
            errors.push('userId is required.');
        }
        if (!input.description?.trim()) {
            errors.push('description is required.');
        }
        if (!input.categoryId?.trim()) {
            errors.push('categoryId is required.');
        } else if (!(await this.deps.isValidCategoryId(input.categoryId.trim()))) {
            errors.push('categoryId does not exist in the MOVE catalog.');
        }
        if (!isValidOptionalNumber(input.value)) {
            errors.push('value must be a non-negative number when provided.');
        }
        if (!isValidOptionalNumber(input.size)) {
            errors.push('size must be a non-negative number when provided.');
        }
        if (errors.length > 0) {
            throw new CatalogValidationError(errors);
        }
    }

    private validateUserId(userId: string): void {
        if (!userId?.trim()) {
            throw new CatalogValidationError(['userId is required.']);
        }
    }

    private validateId(id: string, fieldName: string): void {
        if (!id?.trim()) {
            throw new CatalogValidationError([`${fieldName} is required.`]);
        }
    }
}

function normalizeOptional(value: string | undefined): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
}

function normalizeOptionalNumber(value: number | undefined): number | null {
    return value === undefined ? null : value;
}

function isValidOptionalNumber(value: number | undefined): boolean {
    return value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
}
