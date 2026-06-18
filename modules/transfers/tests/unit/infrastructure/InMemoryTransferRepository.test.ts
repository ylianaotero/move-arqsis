import { InMemoryTransferRepository } from '../../../src/infrastructure/InMemoryTransferRepository';
import { describeTransferRepositoryContract } from '../../shared/transferRepository.contract';

describeTransferRepositoryContract(
    'InMemoryTransferRepository',
    () => new InMemoryTransferRepository()
);
