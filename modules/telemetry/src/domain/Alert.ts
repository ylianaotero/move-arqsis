export enum AlertType {
    RedZoneEntry = 'red_zone_entry',
    ProlongedStop = 'prolonged_stop',
}

export enum AlertStatus {
    Active = 'active',
    Resolved = 'resolved',
}

export interface Alert {
    id: string;
    transferId: string;
    type: AlertType;
    status: AlertStatus;
    description: string;
    latitude: number | null;
    longitude: number | null;
    triggeredAt: Date;
    resolvedAt: Date | null;
    createdAt: Date;
}
