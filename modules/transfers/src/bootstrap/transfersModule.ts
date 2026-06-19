import { ManageVehicles } from '../application/ManageVehicles';
import type { VehicleRepository } from '../application/ports/VehicleRepository';
import { QueryTransfers } from '../application/QueryTransfers';
import { RegisterTransferForBooking } from '../application/RegisterTransferForBooking';
import type { EventSubscriber } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';
import { createPgPool, SystemClock, UuidGenerator } from '@move/shared/infrastructure';

import type { TransferRepository } from '../application/ports/TransferRepository';
import { InMemoryTransferRepository } from '../infrastructure/InMemoryTransferRepository';
import { InMemoryVehicleRepository } from '../infrastructure/InMemoryVehicleRepository';
import { PostgresTransferRepository } from '../infrastructure/PostgresTransferRepository';
import { PostgresVehicleRepository } from '../infrastructure/PostgresVehicleRepository';

export interface TransfersModule {
    queryTransfers: QueryTransfers;
    registerTransferForBooking: RegisterTransferForBooking;
    manageVehicles: ManageVehicles;
    vehicleRepository: VehicleRepository;
}

export interface CreateTransfersModuleOptions {
    eventSubscriber?: EventSubscriber;
    /** When set (or via `DATABASE_URL` env), wires the Postgres transfer repository. */
    databaseUrl?: string;
    transferRepository?: TransferRepository;
    vehicleRepository?: VehicleRepository;
}

/**
 * Bootstraps the transfers service: repository, use cases and the subscription that turns confirmed
 * bookings into transfers. Cross-service input arrives only by event, never by reading bookings'
 * tables.
 */
export function createTransfersModule(options: CreateTransfersModuleOptions = {}): TransfersModule {
    const repository = createTransferRepository(options);
    const vehicleRepository = createVehicleRepository(options);
    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();

    const registerTransferForBooking = new RegisterTransferForBooking({
        repository,
        idGenerator,
        clock,
    });
    const queryTransfers = new QueryTransfers({ repository });
    const manageVehicles = new ManageVehicles({
        clock,
        idGenerator,
        vehicleRepository,
    });

    options.eventSubscriber?.subscribe<BookingCreatedPayload>(BOOKING_CREATED, async (event) => {
        await registerTransferForBooking.fromBooking(event.payload);
    });

    return { queryTransfers, registerTransferForBooking, manageVehicles, vehicleRepository };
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

function createVehicleRepository(options: CreateTransfersModuleOptions): VehicleRepository {
    if (options.vehicleRepository) {
        return options.vehicleRepository;
    }

    const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
    if (databaseUrl) {
        return new PostgresVehicleRepository(createPgPool(databaseUrl, 'transfers'));
    }

    return new InMemoryVehicleRepository();
}
