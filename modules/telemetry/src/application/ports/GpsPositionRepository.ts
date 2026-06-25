import type { GpsPosition } from '../../domain/GpsPosition';

export interface GpsPositionRepository {
    save(position: GpsPosition): Promise<void>;
    listRecentByTransfer(
        transferId: string,
        since: Date,
        limit?: number
    ): Promise<GpsPosition[]>;
}
