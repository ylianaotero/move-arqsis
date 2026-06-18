import type { BookingRejectedPayload } from '@move/shared/domain';

export interface CustomerNotifier {
    notifyBookingRejected(payload: BookingRejectedPayload): Promise<void>;
}