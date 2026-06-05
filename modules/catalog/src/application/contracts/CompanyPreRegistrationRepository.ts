import type { CompanyPreRegistration, PreRegisteredGood } from '../../domain/CompanyPreRegistration';

export interface CompanyPreRegistrationRepository {
    list(companyId: string): Promise<CompanyPreRegistration>;

    saveGood(good: PreRegisteredGood): Promise<void>;
    findGood(companyId: string, goodId: string): Promise<PreRegisteredGood | null>;
    deleteGood(companyId: string, goodId: string): Promise<boolean>;
}
