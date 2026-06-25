import { SystemClock, UuidGenerator, createPgPool, ObservedEventPublisher, RabbitMqEventPublisher, resolveRabbitMqUrl, RabbitMqEventSubscriber, registerDomainEventObserver, type ServiceObservability } from '@move/shared/infrastructure';
import type { EventPublisher, EventSubscriber } from '@move/shared/application';

import { DetectGpsSituations } from '../application/DetectGpsSituations';
import { QueryAlerts } from '../application/QueryAlerts';
import { RecordGpsPosition } from '../application/RecordGpsPosition';
import type { ActiveTransferLookup } from '../application/ports/ActiveTransferLookup';
import type { AlertRepository } from '../application/ports/AlertRepository';
import type { GpsDeviceRegistry } from '../application/ports/GpsDeviceRegistry';
import type { GpsPositionRepository } from '../application/ports/GpsPositionRepository';
import type { TelemetryProjection } from '../application/ports/TelemetryProjection';
import type { ZoneCatalog } from '../application/ports/ZoneCatalog';
import { InMemoryAlertRepository } from '../infrastructure/InMemoryAlertRepository';
import { InMemoryGpsPositionRepository } from '../infrastructure/InMemoryGpsPositionRepository';
import { InMemoryTelemetryProjection } from '../infrastructure/InMemoryTelemetryProjection';
import { PostgresAlertRepository } from '../infrastructure/PostgresAlertRepository';
import { PostgresGpsPositionRepository } from '../infrastructure/PostgresGpsPositionRepository';
import { PostgresTelemetryProjection } from '../infrastructure/PostgresTelemetryProjection';
import {
    ProjectionActiveTransferLookup,
    ProjectionGpsDeviceRegistry,
    ProjectionZoneCatalog,
} from '../infrastructure/ProjectionAdapters';
import { seedTelemetryProjectionFromTransfers } from '../infrastructure/seedTelemetryProjectionFromTransfers';
import { registerTelemetryProjectionHandlers } from '../infrastructure/TelemetryProjectionUpdater';

export interface TelemetryModule {
    recordGpsPosition: RecordGpsPosition;
    queryAlerts: QueryAlerts;
    projection: TelemetryProjection;
}

export interface CreateTelemetryModuleOptions {
    telemetryDatabaseUrl?: string;
    transfersBaseUrl?: string;
    gpsPositionRepository?: GpsPositionRepository;
    alertRepository?: AlertRepository;
    gpsDeviceRegistry?: GpsDeviceRegistry;
    zoneCatalog?: ZoneCatalog;
    activeTransferLookup?: ActiveTransferLookup;
    projection?: TelemetryProjection;
    eventPublisher?: EventPublisher;
    prolongedStopMinutes?: number;
    prolongedStopRadiusMeters?: number;
}

export function createTelemetryModule(options: CreateTelemetryModuleOptions = {}): TelemetryModule {
    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();
    const projection = resolveProjection(options);

    const gpsPositionRepository =
        options.gpsPositionRepository ?? createGpsPositionRepository(options);
    const alertRepository = options.alertRepository ?? createAlertRepository(options);

    const gpsDeviceRegistry =
        options.gpsDeviceRegistry ?? new ProjectionGpsDeviceRegistry(projection);
    const zoneCatalog = options.zoneCatalog ?? new ProjectionZoneCatalog(projection);
    const activeTransferLookup =
        options.activeTransferLookup ?? new ProjectionActiveTransferLookup(projection);

    const gpsSituationDetector = new DetectGpsSituations({
        clock,
        idGenerator,
        zoneCatalog,
        gpsPositionRepository,
        alertRepository,
        eventPublisher: options.eventPublisher,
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

    return { recordGpsPosition, queryAlerts, projection };
}

export interface CreateTelemetryRuntimeOptions extends CreateTelemetryModuleOptions {
    eventSubscriber?: EventSubscriber;
    skipBootstrapSync?: boolean;
    observability?: ServiceObservability;
}

export async function bootstrapTelemetryRuntime(
    options: CreateTelemetryRuntimeOptions = {}
): Promise<{ module: TelemetryModule; eventSubscriber?: EventSubscriber }> {
    const projection = resolveProjection(options);
    const transfersBaseUrl =
        options.transfersBaseUrl ?? process.env.TRANSFERS_URL ?? 'http://localhost:3100';
    const skipBootstrapSync =
        options.skipBootstrapSync ?? process.env.TELEMETRY_SKIP_BOOTSTRAP_SYNC === '1';

    const rabbitMqUrl = resolveRabbitMqUrl();
    const rawEventPublisher =
        options.eventPublisher ??
        (rabbitMqUrl ? new RabbitMqEventPublisher(rabbitMqUrl) : undefined);
    const eventPublisher =
        rawEventPublisher && options.observability
            ? new ObservedEventPublisher(
                  rawEventPublisher,
                  options.observability.logger,
                  options.observability.metrics
              )
            : rawEventPublisher;
    const eventSubscriber =
        options.eventSubscriber ??
        (rabbitMqUrl ? new RabbitMqEventSubscriber(rabbitMqUrl, 'move.telemetry') : undefined);

    if (eventSubscriber) {
        registerTelemetryProjectionHandlers(eventSubscriber, projection);
        if (options.observability) {
            registerDomainEventObserver(
                eventSubscriber,
                options.observability.logger,
                options.observability.metrics
            );
        }
        if (eventSubscriber instanceof RabbitMqEventSubscriber) {
            await eventSubscriber.start();
        }
    }

    if (!skipBootstrapSync) {
        try {
            await seedTelemetryProjectionFromTransfers(projection, transfersBaseUrl);
        } catch (error) {
            if (options.observability) {
                options.observability.logger.warn(
                    { err: error instanceof Error ? error.message : String(error) },
                    'telemetry bootstrap sync from transfers failed'
                );
            } else {
                console.warn(
                    'Telemetry bootstrap sync from transfers failed — projection may be incomplete until RabbitMQ events arrive.',
                    error
                );
            }
        }
    }

    const module = createTelemetryModule({ ...options, projection, eventPublisher });
    return { module, eventSubscriber };
}

function resolveProjection(options: CreateTelemetryModuleOptions): TelemetryProjection {
    if (options.projection) {
        return options.projection;
    }

    const databaseUrl =
        options.telemetryDatabaseUrl ??
        process.env.TELEMETRY_DATABASE_URL ??
        process.env.DATABASE_URL;
    if (databaseUrl) {
        return new PostgresTelemetryProjection(createPgPool(databaseUrl, 'telemetry'));
    }

    return new InMemoryTelemetryProjection();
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
