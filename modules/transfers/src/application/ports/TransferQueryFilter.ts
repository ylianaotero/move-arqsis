import type { QueryPage } from '@move/shared/application';

import type { Transfer } from '../../domain/Transfer';

export interface TransferQueryFilter {
    active?: boolean;
    vehicleId?: string;
    driverId?: string;
    categoryId?: string;
    page: number;
    pageSize: number;
}

export type TransferQueryPage = QueryPage<Transfer>;
