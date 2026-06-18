import { InMemoryBookingRepository } from '../../../src/infrastructure/InMemoryBookingRepository';
import { describeBookingRepositoryContract } from '../../shared/bookingRepository.contract';

describeBookingRepositoryContract('InMemoryBookingRepository', () => new InMemoryBookingRepository());
