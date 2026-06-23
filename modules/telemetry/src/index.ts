export { AlertStatus, AlertType } from './domain/Alert';
export type { Alert } from './domain/Alert';
export type { GpsPosition } from './domain/GpsPosition';
export {
    TelemetryValidationError,
    TelemetryNotFoundError,
    TelemetryRejectedError,
} from './domain/errors';

export { RecordGpsPosition } from './application/RecordGpsPosition';
export { DetectGpsSituations } from './application/DetectGpsSituations';
export { QueryAlerts } from './application/QueryAlerts';

export type { GpsSituationDetector } from './application/ports/GpsSituationDetector';
export type { GpsDeviceRegistry } from './application/ports/GpsDeviceRegistry';

export { InMemoryAlertRepository } from './infrastructure/InMemoryAlertRepository';
export { InMemoryGpsPositionRepository } from './infrastructure/InMemoryGpsPositionRepository';

export { createTelemetryModule, bootstrapTelemetryRuntime } from './bootstrap/telemetryModule';
export type {
    TelemetryModule,
    CreateTelemetryModuleOptions,
    CreateTelemetryRuntimeOptions,
} from './bootstrap/telemetryModule';

export { createTelemetryApp, createTelemetryServer } from './http/createTelemetryServer';
export type { TelemetryProjection, ProjectedZone } from './application/ports/TelemetryProjection';
export { InMemoryTelemetryProjection } from './infrastructure/InMemoryTelemetryProjection';
export { PostgresTelemetryProjection } from './infrastructure/PostgresTelemetryProjection';
export { registerTelemetryProjectionHandlers } from './infrastructure/TelemetryProjectionUpdater';
export { seedTelemetryProjectionFromTransfers } from './infrastructure/seedTelemetryProjectionFromTransfers';
