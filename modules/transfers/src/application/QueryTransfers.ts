import type { Transfer } from '../domain/Transfer';
import type { TransferRepository } from './ports/TransferRepository';

export interface QueryTransfersDeps {
    repository: TransferRepository;
}

export class QueryTransfers {
    constructor(private readonly deps: QueryTransfersDeps) {}

    async list(): Promise<Transfer[]> {
        return this.deps.repository.list();
    }

    async getById(transferId: string): Promise<Transfer | null> {
        return this.deps.repository.findById(transferId.trim());
    }
}
