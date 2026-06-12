import type { EventSubscriber } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';
import { SystemClock, UuidGenerator } from '@move/shared/infrastructure';

import { QueryTransfers } from '../application/QueryTransfers';
import { RegisterTransferForBooking } from '../application/RegisterTransferForBooking';
import { InMemoryTransferRepository } from '../infrastructure/InMemoryTransferRepository';

export interface TransfersModule {
    queryTransfers: QueryTransfers;
    registerTransferForBooking: RegisterTransferForBooking;
}

export interface CreateTransfersModuleOptions {
    eventSubscriber?: EventSubscriber;
}

/**
 * Bootstraps the transfers service: repository, use cases and the subscription that turns confirmed
 * bookings into transfers. Cross-service input arrives only by event, never by reading bookings'
 * tables.
 */
export function createTransfersModule(options: CreateTransfersModuleOptions = {}): TransfersModule {
    const repository = new InMemoryTransferRepository();

    const registerTransferForBooking = new RegisterTransferForBooking({
        repository,
        idGenerator: new UuidGenerator(),
        clock: new SystemClock(),
    });
    const queryTransfers = new QueryTransfers({ repository });

    options.eventSubscriber?.subscribe<BookingCreatedPayload>(BOOKING_CREATED, async (event) => {
        await registerTransferForBooking.fromBooking(event.payload);
    });

    return { queryTransfers, registerTransferForBooking };
}
