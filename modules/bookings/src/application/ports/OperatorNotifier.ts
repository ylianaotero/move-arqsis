import type { Booking } from '../../domain/Booking';

/**
 * Port to notify an Operator about a booking whose goods could not be classified
 * automatically (F4.1 → F19). The spec requires this notification to happen in under one
 * second, so the implementation must be non-blocking (e.g. enqueue the event).
 */
export interface OperatorNotifier {
    notifyUnclassifiedBooking(booking: Booking): Promise<void>;
}
