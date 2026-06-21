export interface Vehicle {
    id: string;
    licensePlate: string;
    type: string;
    capacity: number;
    available: boolean;
    gpsDeviceId: string;
    customCharacteristics: Record<string, string>;
    createdAt: Date;
    updatedAt: Date;
}
