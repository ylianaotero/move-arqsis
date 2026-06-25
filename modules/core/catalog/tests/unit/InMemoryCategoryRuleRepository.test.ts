import { InMemoryCategoryRuleRepository } from '../../src/infrastructure/InMemoryCategoryRuleRepository';
import { describeCategoryRuleRepositoryContract } from '../shared/categoryRuleRepository.contract';

describeCategoryRuleRepositoryContract(
    'InMemoryCategoryRuleRepository',
    () => new InMemoryCategoryRuleRepository()
);
