import type { EventSubscriber } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';
import { createPgPool, SystemClock, UuidGenerator } from '@move/shared/infrastructure';

import { QueryTransfers } from '../application/QueryTransfers';
import { RegisterTransferForBooking } from '../application/RegisterTransferForBooking';
import type { TransferRepository } from '../application/ports/TransferRepository';
import { InMemoryTransferRepository } from '../infrastructure/InMemoryTransferRepository';
import { PostgresTransferRepository } from '../infrastructure/PostgresTransferRepository';

export interface TransfersModule {
    queryTransfers: QueryTransfers;
    registerTransferForBooking: RegisterTransferForBooking;
}

export interface CreateTransfersModuleOptions {
    eventSubscriber?: EventSubscriber;
    /** When set (or via `DATABASE_URL` env), wires the Postgres transfer repository. */
    databaseUrl?: string;
    transferRepository?: TransferRepository;
}

/**
 * Bootstraps the transfers service: repository, use cases and the subscription that turns confirmed
 * bookings into transfers. Cross-service input arrives only by event, never by reading bookings'
 * tables.
 */
export function createTransfersModule(options: CreateTransfersModuleOptions = {}): TransfersModule {
    const repository = createTransferRepository(options);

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

function createTransferRepository(options: CreateTransfersModuleOptions): TransferRepository {
    if (options.transferRepository) {
        return options.transferRepository;
    }

    const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
    if (databaseUrl) {
        return new PostgresTransferRepository(createPgPool(databaseUrl, 'transfers'));
    }

    return new InMemoryTransferRepository();
}
