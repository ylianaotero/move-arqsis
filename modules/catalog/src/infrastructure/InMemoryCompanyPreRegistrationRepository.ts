import type { CompanyPreRegistration, PreRegisteredGood } from '../domain/CompanyPreRegistration';
import type { CompanyPreRegistrationRepository } from '../application/contracts/CompanyPreRegistrationRepository';

export class InMemoryCompanyPreRegistrationRepository implements CompanyPreRegistrationRepository {
    private readonly goodsByCompany = new Map<string, Map<string, PreRegisteredGood>>();

    async list(companyId: string): Promise<CompanyPreRegistration> {
        return {
            companyId,
            goods: Array.from(this.goodsByCompany.get(companyId)?.values() ?? []),
        };
    }

    async saveGood(good: PreRegisteredGood): Promise<void> {
        this.goodsFor(good.companyId).set(good.id, good);
    }

    async findGood(companyId: string, goodId: string): Promise<PreRegisteredGood | null> {
        return this.goodsByCompany.get(companyId)?.get(goodId) ?? null;
    }

    async deleteGood(companyId: string, goodId: string): Promise<boolean> {
        return this.goodsByCompany.get(companyId)?.delete(goodId) ?? false;
    }

    private goodsFor(companyId: string): Map<string, PreRegisteredGood> {
        const existing = this.goodsByCompany.get(companyId);
        if (existing) {
            return existing;
        }
        const created = new Map<string, PreRegisteredGood>();
        this.goodsByCompany.set(companyId, created);
        return created;
    }
}
