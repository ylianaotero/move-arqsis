import type { EventPublisher, EventSubscriber } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';
import {
    createPgPool,
    RabbitMqEventPublisher,
    resolveRabbitMqUrl,
    SystemClock,
    UuidGenerator,
} from '@move/shared/infrastructure';

import { AssignVehicleAndDriver } from '../application/AssignVehicleAndDriver';
import { CompleteTransfer } from '../application/CompleteTransfer';
import { ManageVehicles } from '../application/ManageVehicles';
import { ManageZones } from '../application/ManageZones';
import { QueryTransfers } from '../application/QueryTransfers';
import { RegisterTransferForBooking } from '../application/RegisterTransferForBooking';
import { StartTransfer } from '../application/StartTransfer';
import type { TransferRepository } from '../application/ports/TransferRepository';
import type { VehicleRepository } from '../application/ports/VehicleRepository';
import type { ZoneRepository } from '../application/ports/ZoneRepository';
import type { ActiveAlertsLookup } from '../application/ports/ActiveAlertsLookup';
import { InMemoryTransferRepository } from '../infrastructure/InMemoryTransferRepository';
import { InMemoryVehicleRepository } from '../infrastructure/InMemoryVehicleRepository';
import { InMemoryZoneRepository } from '../infrastructure/InMemoryZoneRepository';
import { HttpActiveAlertsLookup } from '../infrastructure/HttpActiveAlertsLookup';
import { PostgresTransferRepository } from '../infrastructure/PostgresTransferRepository';
import { PostgresVehicleRepository } from '../infrastructure/PostgresVehicleRepository';
import { PostgresZoneRepository } from '../infrastructure/PostgresZoneRepository';

export interface TransfersModule {
    queryTransfers: QueryTransfers;
    registerTransferForBooking: RegisterTransferForBooking;
    assignVehicleAndDriver: AssignVehicleAndDriver;
    startTransfer: StartTransfer;
    completeTransfer: CompleteTransfer;
    manageVehicles: ManageVehicles;
    manageZones: ManageZones;
    vehicleRepository: VehicleRepository;
    zoneRepository: ZoneRepository;
    transferRepository: TransferRepository;
}

export interface CreateTransfersModuleOptions {
    eventSubscriber?: EventSubscriber;
    eventPublisher?: EventPublisher;
    /** When set (or via `DATABASE_URL` env), wires the Postgres transfer repository. */
    databaseUrl?: string;
    transferRepository?: TransferRepository;
    vehicleRepository?: VehicleRepository;
    zoneRepository?: ZoneRepository;
    /** F18 v2: telemetry active alerts. Defaults to HTTP when `TELEMETRY_URL` is set. */
    activeAlertsLookup?: ActiveAlertsLookup;
}

/**
 * Bootstraps the transfers service: repository, use cases and the subscription that turns confirmed
 * bookings into transfers. Cross-service input arrives only by event, never by reading bookings'
 * tables.
 */
export function createTransfersModule(options: CreateTransfersModuleOptions = {}): TransfersModule {
    const repository = createTransferRepository(options);
    const vehicleRepository = createVehicleRepository(options);
    const zoneRepository = createZoneRepository(options);
    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();

    const rabbitMqUrl = resolveRabbitMqUrl();
    const crossContainerEventPublisher =
        options.eventPublisher ??
        (rabbitMqUrl ? new RabbitMqEventPublisher(rabbitMqUrl) : { publish: async () => {} });

    const registerTransferForBooking = new RegisterTransferForBooking({
        repository,
        idGenerator,
        clock,
    });
    const queryTransfers = new QueryTransfers({
        repository,
        vehicleRepository,
        activeAlertsLookup: createActiveAlertsLookup(options),
    });
    const manageVehicles = new ManageVehicles({
        clock,
        idGenerator,
        vehicleRepository,
        eventPublisher: crossContainerEventPublisher,
    });
    const manageZones = new ManageZones({
        clock,
        idGenerator,
        zoneRepository,
        eventPublisher: crossContainerEventPublisher,
    });
    const assignVehicleAndDriver = new AssignVehicleAndDriver({
        transferRepository: repository,
        vehicleRepository,
        eventPublisher: crossContainerEventPublisher,
        clock,
    });
    const startTransfer = new StartTransfer({
        transferRepository: repository,
        vehicleRepository,
        eventPublisher: crossContainerEventPublisher,
        clock,
    });
    const completeTransfer = new CompleteTransfer({
        transferRepository: repository,
        vehicleRepository,
        eventPublisher: crossContainerEventPublisher,
        clock,
    });

    options.eventSubscriber?.subscribe<BookingCreatedPayload>(BOOKING_CREATED, async (event) => {
        await registerTransferForBooking.fromBooking(event.payload);
    });

    return {
        queryTransfers,
        registerTransferForBooking,
        assignVehicleAndDriver,
        startTransfer,
        completeTransfer,
        manageVehicles,
        manageZones,
        vehicleRepository,
        zoneRepository,
        transferRepository: repository,
    };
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

function createZoneRepository(options: CreateTransfersModuleOptions): ZoneRepository {
    if (options.zoneRepository) {
        return options.zoneRepository;
    }

    const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
    if (databaseUrl) {
        return new PostgresZoneRepository(createPgPool(databaseUrl, 'transfers'));
    }

    return new InMemoryZoneRepository();
}

function createActiveAlertsLookup(options: CreateTransfersModuleOptions): ActiveAlertsLookup | undefined {
    if (options.activeAlertsLookup) {
        return options.activeAlertsLookup;
    }

    const telemetryUrl = process.env.TELEMETRY_URL?.trim();
    if (!telemetryUrl) {
        return undefined;
    }

    return new HttpActiveAlertsLookup(telemetryUrl);
}
