import type { Booking } from '../../domain/Booking';


export interface BookingRepository {
    save(booking: Booking): Promise<void>;
    findById(id: string): Promise<Booking | null>;
    existsByCategoryId(categoryId: string): Promise<boolean>;
}
