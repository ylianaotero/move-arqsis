import type { BookingCategorySnapshot } from '@move/shared/domain';

export enum TransferStatus {
    Requested = 'requested',
    Assigned = 'assigned',
    InProgress = 'in_progress',
    Completed = 'completed',
}

export interface TransferGoodSnapshot {
    description: string;
    size?: number;
    categoryId: string;
}

export interface Transfer {
    id: string;
    bookingId: string;
    customerId: string;
    status: TransferStatus;
    createdAt: Date;
    scheduledAt: Date;
    /** Display label (from booking route). */
    origin: string;
    originLatitude: number | null;
    originLongitude: number | null;
    destination: string;
    destinationLatitude: number | null;
    destinationLongitude: number | null;
    goods: TransferGoodSnapshot[];
    vehicleId: string | null;
    driverId: string | null;
    assignedAt: Date | null;
    startedAt: Date | null;
    completedAt: Date | null;
    generatesAlerts: boolean;
    categories: BookingCategorySnapshot[];
}

/** Sum of goods load; missing size counts as 1 unit (F12 policy). */
export function totalGoodsLoad(goods: readonly TransferGoodSnapshot[]): number {
    return goods.reduce((total, good) => total + (good.size ?? 1), 0);
}
