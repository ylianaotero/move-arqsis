import type { BookingRejectedPayload } from '@move/shared/domain';

import type { CustomerNotifier } from '../application/ports/CustomerNotifier';

export interface CustomerEmailRecord {
    bookingId: string;
    customerId: string;
    sentAt: Date;
    subject: string;
    body: string;
}

export class InMemoryCustomerNotifier implements CustomerNotifier {
    private readonly emails: CustomerEmailRecord[] = [];

    async notifyBookingRejected(payload: BookingRejectedPayload): Promise<void> {
        this.emails.push({
            bookingId: payload.bookingId,
            customerId: payload.customerId,
            sentAt: new Date(),
            subject: 'MOVE no puede satisfacer su reserva',
            body: [
                'Estimado cliente,',
                '',
                'Lamentablemente no podemos satisfacer su reserva.',
                `Origen: ${payload.origin}`,
                `Destino: ${payload.destination}`,
                `Fecha: ${payload.date}`,
                '',
                'Saludos,',
                'Equipo MOVE',
            ].join('\n'),
        });
    }

    get sent(): readonly CustomerEmailRecord[] {
        return this.emails;
    }
}