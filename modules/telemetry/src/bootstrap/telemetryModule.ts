import { SystemClock, UuidGenerator, createPgPool, resolveRabbitMqUrl, RabbitMqEventSubscriber } from '@move/shared/infrastructure';
import type { EventSubscriber } from '@move/shared/application';

import { DetectGpsSituations } from '../application/DetectGpsSituations';
import { QueryAlerts } from '../application/QueryAlerts';
import { RecordGpsPosition } from '../application/RecordGpsPosition';
import type { ActiveTransferLookup } from '../application/ports/ActiveTransferLookup';
import type { AlertRepository } from '../application/ports/AlertRepository';
import type { GpsDeviceRegistry } from '../application/ports/GpsDeviceRegistry';
import type { GpsPositionRepository } from '../application/ports/GpsPositionRepository';
import type { ZoneCatalog } from '../application/ports/ZoneCatalog';
import { InMemoryAlertRepository } from '../infrastructure/InMemoryAlertRepository';
import { InMemoryGpsPositionRepository } from '../infrastructure/InMemoryGpsPositionRepository';
import { PostgresAlertRepository } from '../infrastructure/PostgresAlertRepository';
import { PostgresGpsPositionRepository } from '../infrastructure/PostgresGpsPositionRepository';
import {
    ReadModelActiveTransferLookup,
    ReadModelGpsDeviceRegistry,
    ReadModelZoneCatalog,
} from '../infrastructure/ReadModelAdapters';
import { seedTelemetryReadModelFromTransfers } from '../infrastructure/seedTelemetryReadModelFromTransfers';
import { TelemetryReadModel } from '../infrastructure/TelemetryReadModel';
import { registerTelemetryProjectionHandlers } from '../infrastructure/TelemetryProjectionUpdater';

export interface TelemetryModule {
    recordGpsPosition: RecordGpsPosition;
    queryAlerts: QueryAlerts;
    readModel: TelemetryReadModel;
}

export interface CreateTelemetryModuleOptions {
    telemetryDatabaseUrl?: string;
    transfersBaseUrl?: string;
    gpsPositionRepository?: GpsPositionRepository;
    alertRepository?: AlertRepository;
    gpsDeviceRegistry?: GpsDeviceRegistry;
    zoneCatalog?: ZoneCatalog;
    activeTransferLookup?: ActiveTransferLookup;
    readModel?: TelemetryReadModel;
    prolongedStopMinutes?: number;
    prolongedStopRadiusMeters?: number;
}

export function createTelemetryModule(options: CreateTelemetryModuleOptions = {}): TelemetryModule {
    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();
    const readModel = options.readModel ?? new TelemetryReadModel();

    const gpsPositionRepository =
        options.gpsPositionRepository ?? createGpsPositionRepository(options);
    const alertRepository = options.alertRepository ?? createAlertRepository(options);

    const gpsDeviceRegistry =
        options.gpsDeviceRegistry ?? new ReadModelGpsDeviceRegistry(readModel);
    const zoneCatalog = options.zoneCatalog ?? new ReadModelZoneCatalog(readModel);
    const activeTransferLookup =
        options.activeTransferLookup ?? new ReadModelActiveTransferLookup(readModel);

    const gpsSituationDetector = new DetectGpsSituations({
        clock,
        idGenerator,
        zoneCatalog,
        gpsPositionRepository,
        alertRepository,
        prolongedStopMinutes: options.prolongedStopMinutes ?? readNumberEnv('TELEMETRY_STOP_MINUTES', 5),
        prolongedStopRadiusMeters:
            options.prolongedStopRadiusMeters ?? readNumberEnv('TELEMETRY_STOP_RADIUS_METERS', 50),
    });

    const recordGpsPosition = new RecordGpsPosition({
        clock,
        idGenerator,
        gpsPositionRepository,
        gpsDeviceRegistry,
        activeTransferLookup,
        gpsSituationDetector,
    });

    const queryAlerts = new QueryAlerts({ alertRepository });

    return { recordGpsPosition, queryAlerts, readModel };
}

export interface CreateTelemetryRuntimeOptions extends CreateTelemetryModuleOptions {
    eventSubscriber?: EventSubscriber;
    /** Skip HTTP catch-up from transfers (tests / local without transfers). */
    skipBootstrapSync?: boolean;
}

export async function bootstrapTelemetryRuntime(
    options: CreateTelemetryRuntimeOptions = {}
): Promise<{ module: TelemetryModule; eventSubscriber?: EventSubscriber }> {
    const readModel = options.readModel ?? new TelemetryReadModel();
    const transfersBaseUrl =
        options.transfersBaseUrl ?? process.env.TRANSFERS_URL ?? 'http://localhost:3100';
    const skipBootstrapSync =
        options.skipBootstrapSync ?? process.env.TELEMETRY_SKIP_BOOTSTRAP_SYNC === '1';

    const rabbitMqUrl = resolveRabbitMqUrl();
    const eventSubscriber =
        options.eventSubscriber ??
        (rabbitMqUrl ? new RabbitMqEventSubscriber(rabbitMqUrl, 'move.telemetry') : undefined);

    if (eventSubscriber) {
        registerTelemetryProjectionHandlers(eventSubscriber, readModel);
        if (eventSubscriber instanceof RabbitMqEventSubscriber) {
            await eventSubscriber.start();
        }
    }

    if (!skipBootstrapSync) {
        try {
            await seedTelemetryReadModelFromTransfers(readModel, transfersBaseUrl);
        } catch (error) {
            console.warn(
                'Telemetry bootstrap sync from transfers failed — read model may be incomplete until RabbitMQ events arrive.',
                error
            );
        }
    }

    const module = createTelemetryModule({ ...options, readModel });
    return { module, eventSubscriber };
}

function createGpsPositionRepository(
    options: CreateTelemetryModuleOptions
): GpsPositionRepository {
    if (options.gpsPositionRepository) {
        return options.gpsPositionRepository;
    }

    const databaseUrl =
        options.telemetryDatabaseUrl ??
        process.env.TELEMETRY_DATABASE_URL ??
        process.env.DATABASE_URL;
    if (databaseUrl) {
        return new PostgresGpsPositionRepository(createPgPool(databaseUrl, 'telemetry'));
    }

    return new InMemoryGpsPositionRepository();
}

function createAlertRepository(options: CreateTelemetryModuleOptions): AlertRepository {
    if (options.alertRepository) {
        return options.alertRepository;
    }

    const databaseUrl =
        options.telemetryDatabaseUrl ??
        process.env.TELEMETRY_DATABASE_URL ??
        process.env.DATABASE_URL;
    if (databaseUrl) {
        return new PostgresAlertRepository(createPgPool(databaseUrl, 'telemetry'));
    }

    return new InMemoryAlertRepository();
}

function readNumberEnv(name: string, fallback: number): number {
    const raw = process.env[name];
    if (!raw) {
        return fallback;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
