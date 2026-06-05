import type { Booking } from '../../domain/Booking';

/** Port to notify an Operator about a booking whose goods could not be classified automatically. */
export interface OperatorNotifier {
    notifyUnclassifiedBooking(booking: Booking): Promise<void>;
}
