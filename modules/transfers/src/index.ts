export { TransferStatus, totalGoodsLoad } from './domain/Transfer';
export type { Transfer, TransferGoodSnapshot } from './domain/Transfer';
export type { Vehicle } from './domain/Vehicle';
export {
    TransfersValidationError,
    TransfersNotFoundError,
    TransfersConflictError,
} from './domain/errors';

export type { TransferRepository } from './application/ports/TransferRepository';
export type { VehicleRepository } from './application/ports/VehicleRepository';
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

export { InMemoryTransferRepository } from './infrastructure/InMemoryTransferRepository';
export { PostgresTransferRepository } from './infrastructure/PostgresTransferRepository';
export { InMemoryVehicleRepository } from './infrastructure/InMemoryVehicleRepository';
export { PostgresVehicleRepository } from './infrastructure/PostgresVehicleRepository';

export { createTransfersModule } from './bootstrap/transfersModule';
export type { TransfersModule, CreateTransfersModuleOptions } from './bootstrap/transfersModule';

export { createTransfersApp, createTransfersServer } from './http/createTransfersServer';
