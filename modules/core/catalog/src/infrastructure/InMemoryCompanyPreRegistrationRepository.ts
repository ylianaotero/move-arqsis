import type { CompanyPreRegistration, PreRegisteredGood } from '../domain/CompanyPreRegistration';
import type { CompanyPreRegistrationRepository } from '../application/contracts/CompanyPreRegistrationRepository';

export class InMemoryCompanyPreRegistrationRepository implements CompanyPreRegistrationRepository {
    private readonly goodsByUser = new Map<string, Map<string, PreRegisteredGood>>();

    async list(userId: string): Promise<CompanyPreRegistration> {
        return {
            userId,
            goods: Array.from(this.goodsByUser.get(userId)?.values() ?? []),
        };
    }

    async saveGood(good: PreRegisteredGood): Promise<void> {
        this.goodsFor(good.userId).set(good.id, good);
    }

    async findGood(userId: string, goodId: string): Promise<PreRegisteredGood | null> {
        return this.goodsByUser.get(userId)?.get(goodId) ?? null;
    }

    async deleteGood(userId: string, goodId: string): Promise<boolean> {
        return this.goodsByUser.get(userId)?.delete(goodId) ?? false;
    }

    private goodsFor(userId: string): Map<string, PreRegisteredGood> {
        const existing = this.goodsByUser.get(userId);
        if (existing) {
            return existing;
        }
        const created = new Map<string, PreRegisteredGood>();
        this.goodsByUser.set(userId, created);
        return created;
    }
}
