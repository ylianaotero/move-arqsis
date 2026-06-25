import { InMemoryCompanyPreRegistrationRepository } from '../../src/infrastructure/InMemoryCompanyPreRegistrationRepository';
import { describeCompanyPreRegistrationRepositoryContract } from '../shared/companyPreRegistrationRepository.contract';

describeCompanyPreRegistrationRepositoryContract(
    'InMemoryCompanyPreRegistrationRepository',
    () => new InMemoryCompanyPreRegistrationRepository()
);
