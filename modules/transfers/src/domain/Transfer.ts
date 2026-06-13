export enum TransferStatus {
    Requested = 'requested',
    Assigned = 'assigned',
    InProgress = 'in_progress',
    Completed = 'completed',
}

export interface Transfer {
    id: string;
    bookingId: string;
    customerId: string;
    status: TransferStatus;
    createdAt: Date;
}
