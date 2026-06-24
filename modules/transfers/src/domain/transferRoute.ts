import type { Transfer } from './Transfer';

export interface TransferRoutePointResponse {
    label: string;
    latitude?: number;
    longitude?: number;
}

export function serializeTransferRoutePoint(
    label: string,
    latitude: number | null,
    longitude: number | null
): TransferRoutePointResponse {
    const point: TransferRoutePointResponse = { label };
    if (latitude !== null && longitude !== null) {
        point.latitude = latitude;
        point.longitude = longitude;
    }
    return point;
}

export function transferHasRouteCoordinates(transfer: Transfer): boolean {
    return (
        transfer.originLatitude !== null &&
        transfer.originLongitude !== null &&
        transfer.destinationLatitude !== null &&
        transfer.destinationLongitude !== null
    );
}
