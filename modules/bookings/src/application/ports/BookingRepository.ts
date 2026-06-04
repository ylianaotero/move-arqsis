import type { Booking } from '../../domain/Booking';

/**
 * Booking persistence. Abstracted so the use case is not coupled to a concrete database
 * and can be tested with an in-memory implementation.
 */
export interface BookingRepository {
    save(booking: Booking): Promise<void>;
    findById(id: string): Promise<Booking | null>;
}
