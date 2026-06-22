import type { GpsPositionRepository } from '../application/ports/GpsPositionRepository';
import type { GpsPosition } from '../domain/GpsPosition';

export class InMemoryGpsPositionRepository implements GpsPositionRepository {
    private readonly positions: GpsPosition[] = [];

    async save(position: GpsPosition): Promise<void> {
        this.positions.push({ ...position });
    }

    async listRecentByTransfer(
        transferId: string,
        since: Date,
        limit = 100
    ): Promise<GpsPosition[]> {
        return this.positions
            .filter(
                (position) =>
                    position.transferId === transferId &&
                    position.recordedAt.getTime() >= since.getTime()
            )
            .sort((left, right) => left.recordedAt.getTime() - right.recordedAt.getTime())
            .slice(-limit);
    }
}
