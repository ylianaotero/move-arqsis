export interface GpsPosition {
    id: string;
    deviceId: string;
    transferId: string | null;
    latitude: number;
    longitude: number;
    recordedAt: Date;
    receivedAt: Date;
}

export interface GpsIngestPayload {
    deviceId: string;
    latitude: number;
    longitude: number;
    recordedAt: Date;
}
