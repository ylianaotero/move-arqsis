export interface ActiveTransferSummary {
    id: string;
    vehicleId: string | null;
    categoryIds: string[];
    generatesAlerts: boolean;
}

export interface ActiveTransferLookup {
    findInProgressByDeviceId(deviceId: string): Promise<ActiveTransferSummary | null>;
}
