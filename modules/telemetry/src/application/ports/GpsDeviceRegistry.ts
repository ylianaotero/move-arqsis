/** F14: verifies the GPS device id is registered (F10). */
export interface GpsDeviceRegistry {
    isRegistered(deviceId: string): Promise<boolean>;
}
