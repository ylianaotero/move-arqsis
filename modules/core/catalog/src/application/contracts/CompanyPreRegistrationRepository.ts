import type { CompanyPreRegistration, PreRegisteredGood } from '../../domain/CompanyPreRegistration';

export interface CompanyPreRegistrationRepository {
    list(userId: string): Promise<CompanyPreRegistration>;

    saveGood(good: PreRegisteredGood): Promise<void>;
    findGood(userId: string, goodId: string): Promise<PreRegisteredGood | null>;
    deleteGood(userId: string, goodId: string): Promise<boolean>;
}
