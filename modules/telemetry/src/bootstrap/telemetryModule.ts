import type { EventSubscriber } from '@move/shared/application';
import { SystemClock, UuidGenerator, createPgPool, resolveRabbitMqUrl, RabbitMqEventSubscriber } from '@move/shared/infrastructure';

import { DetectGpsSituations } from '../application/DetectGpsSituations';
import { QueryAlerts } from '../application/QueryAlerts';
import { RecordGpsPosition } from '../application/RecordGpsPosition';
import type { ActiveTransferLookup } from '../application/ports/ActiveTransferLookup';
import type { AlertRepository } from '../application/ports/AlertRepository';
import type { CategoryRuleReader } from '../application/ports/CategoryRuleReader';
import type { GpsPositionRepository } from '../application/ports/GpsPositionRepository';
import type { VehicleRegistry } from '../application/ports/VehicleRegistry';
import type { ZoneCatalog } from '../application/ports/ZoneCatalog';
import { HttpActiveTransferLookup } from '../infrastructure/HttpActiveTransferLookup';
import { HttpCategoryRuleReader } from '../infrastructure/HttpCategoryRuleReader';
import { HttpVehicleRegistry } from '../infrastructure/HttpVehicleRegistry';
import { HttpZoneCatalog } from '../infrastructure/HttpZoneCatalog';
import { InMemoryAlertRepository } from '../infrastructure/InMemoryAlertRepository';
import { InMemoryGpsPositionRepository } from '../infrastructure/InMemoryGpsPositionRepository';
import {
    CachedCategoryRuleReader,
    ProjectingActiveTransferLookup,
    ProjectingVehicleRegistry,
    ProjectingZoneCatalog,
} from '../infrastructure/ProjectingAdapters';
import { PostgresAlertRepository } from '../infrastructure/PostgresAlertRepository';
import { PostgresGpsPositionRepository } from '../infrastructure/PostgresGpsPositionRepository';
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
    coreBaseUrl?: string;
    gpsPositionRepository?: GpsPositionRepository;
    alertRepository?: AlertRepository;
    vehicleRegistry?: VehicleRegistry;
    zoneCatalog?: ZoneCatalog;
    activeTransferLookup?: ActiveTransferLookup;
    categoryRuleReader?: CategoryRuleReader;
    readModel?: TelemetryReadModel;
    prolongedStopMinutes?: number;
    prolongedStopRadiusMeters?: number;
    categoryRuleCacheTtlMs?: number;
}

const DEFAULT_CATEGORY_RULE_CACHE_TTL_MS = 15 * 60 * 1000;

export function createTelemetryModule(options: CreateTelemetryModuleOptions = {}): TelemetryModule {
    const clock = new SystemClock();
    const idGenerator = new UuidGenerator();
    const readModel = options.readModel ?? new TelemetryReadModel();

    const transfersBaseUrl =
        options.transfersBaseUrl ?? process.env.TRANSFERS_URL ?? 'http://localhost:3100';
    const coreBaseUrl = options.coreBaseUrl ?? process.env.CORE_URL ?? 'http://localhost:3000';

    const gpsPositionRepository =
        options.gpsPositionRepository ?? createGpsPositionRepository(options);
    const alertRepository = options.alertRepository ?? createAlertRepository(options);

    const httpVehicleRegistry = new HttpVehicleRegistry(transfersBaseUrl);
    const httpZoneCatalog = new HttpZoneCatalog(transfersBaseUrl);
    const httpActiveTransferLookup = new HttpActiveTransferLookup(transfersBaseUrl);
    const httpCategoryRuleReader = new HttpCategoryRuleReader(coreBaseUrl);

    const vehicleRegistry =
        options.vehicleRegistry ??
        new ProjectingVehicleRegistry(readModel, httpVehicleRegistry);
    const zoneCatalog =
        options.zoneCatalog ?? new ProjectingZoneCatalog(readModel, httpZoneCatalog);
    const activeTransferLookup =
        options.activeTransferLookup ??
        new ProjectingActiveTransferLookup(readModel, httpActiveTransferLookup);
    const categoryRuleReader =
        options.categoryRuleReader ??
        new CachedCategoryRuleReader(
            httpCategoryRuleReader,
            options.categoryRuleCacheTtlMs ?? readCategoryRuleCacheTtlMs()
        );

    const detectGpsSituations = new DetectGpsSituations({
        clock,
        idGenerator,
        zoneCatalog,
        gpsPositionRepository,
        alertRepository,
        categoryRuleReader,
        prolongedStopMinutes: options.prolongedStopMinutes ?? readNumberEnv('TELEMETRY_STOP_MINUTES', 5),
        prolongedStopRadiusMeters:
            options.prolongedStopRadiusMeters ?? readNumberEnv('TELEMETRY_STOP_RADIUS_METERS', 50),
    });

    const recordGpsPosition = new RecordGpsPosition({
        clock,
        idGenerator,
        gpsPositionRepository,
        vehicleRegistry,
        activeTransferLookup,
        detectGpsSituations,
    });

    const queryAlerts = new QueryAlerts({ alertRepository });

    return { recordGpsPosition, queryAlerts, readModel };
}

export interface CreateTelemetryRuntimeOptions extends CreateTelemetryModuleOptions {
    eventSubscriber?: EventSubscriber;
}

export async function bootstrapTelemetryRuntime(
    options: CreateTelemetryRuntimeOptions = {}
): Promise<{ module: TelemetryModule; eventSubscriber?: EventSubscriber }> {
    const readModel = options.readModel ?? new TelemetryReadModel();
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

function readCategoryRuleCacheTtlMs(): number {
    const seconds = readNumberEnv('TELEMETRY_CATEGORY_RULE_CACHE_SECONDS', 900);
    return seconds * 1000;
}
