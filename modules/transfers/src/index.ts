export { TransferStatus, totalGoodsLoad } from './domain/Transfer';
export type { Transfer, TransferGoodSnapshot } from './domain/Transfer';
export type { Vehicle } from './domain/Vehicle';
export { ZoneType } from './domain/Zone';
export type { Zone, GeoJsonPolygon } from './domain/Zone';
export type { ZoneBoundaryVertex } from './domain/zoneBoundary';
export {
    boundaryVerticesToGeoJsonPolygon,
    geoJsonPolygonToBoundaryVertices,
    validateBoundaryVertices,
    validateGeoJsonPolygon,
} from './domain/zoneBoundary';
export {
    TransfersValidationError,
    TransfersNotFoundError,
    TransfersConflictError,
} from './domain/errors';

export type { TransferRepository } from './application/ports/TransferRepository';
export type { VehicleRepository } from './application/ports/VehicleRepository';
export type { ZoneRepository } from './application/ports/ZoneRepository';
export { RegisterTransferForBooking } from './application/RegisterTransferForBooking';
export type { RegisterTransferForBookingDeps } from './application/RegisterTransferForBooking';
export { AssignVehicleAndDriver } from './application/AssignVehicleAndDriver';
export type {
    AssignVehicleAndDriverDeps,
    AssignVehicleAndDriverInput,
} from './application/AssignVehicleAndDriver';
export { StartTransfer } from './application/StartTransfer';
export type { StartTransferDeps, StartTransferInput } from './application/StartTransfer';
export { CompleteTransfer } from './application/CompleteTransfer';
export type { CompleteTransferDeps, CompleteTransferInput } from './application/CompleteTransfer';
export { QueryTransfers } from './application/QueryTransfers';
export type { QueryTransfersDeps } from './application/QueryTransfers';
export { ManageVehicles } from './application/ManageVehicles';
export type {
    ManageVehiclesDeps,
    CreateVehicleInput,
    UpdateVehicleInput,
} from './application/ManageVehicles';
export { ManageZones } from './application/ManageZones';
export type { ManageZonesDeps, CreateZoneInput, UpdateZoneInput } from './application/ManageZones';

export { InMemoryTransferRepository } from './infrastructure/InMemoryTransferRepository';
export { PostgresTransferRepository } from './infrastructure/PostgresTransferRepository';
export { InMemoryVehicleRepository } from './infrastructure/InMemoryVehicleRepository';
export { PostgresVehicleRepository } from './infrastructure/PostgresVehicleRepository';
export { InMemoryZoneRepository } from './infrastructure/InMemoryZoneRepository';
export { PostgresZoneRepository } from './infrastructure/PostgresZoneRepository';

export { createTransfersModule } from './bootstrap/transfersModule';
export type { TransfersModule, CreateTransfersModuleOptions } from './bootstrap/transfersModule';

export { createTransfersApp, createTransfersServer } from './http/createTransfersServer';
