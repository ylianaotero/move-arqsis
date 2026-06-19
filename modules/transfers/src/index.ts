export { TransferStatus } from './domain/Transfer';
export type { Transfer } from './domain/Transfer';

export type { TransferRepository } from './application/ports/TransferRepository';
export { RegisterTransferForBooking } from './application/RegisterTransferForBooking';
export type { RegisterTransferForBookingDeps } from './application/RegisterTransferForBooking';
export { QueryTransfers } from './application/QueryTransfers';
export type { QueryTransfersDeps } from './application/QueryTransfers';

export { InMemoryTransferRepository } from './infrastructure/InMemoryTransferRepository';
export { PostgresTransferRepository } from './infrastructure/PostgresTransferRepository';

export { createTransfersModule } from './bootstrap/transfersModule';
export type { TransfersModule, CreateTransfersModuleOptions } from './bootstrap/transfersModule';

export { createTransfersApp, createTransfersServer } from './http/createTransfersServer';
