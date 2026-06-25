import { computeDestinationPoint, getDistance, getGreatCircleBearing } from 'geolib';

export interface GeoCoordinate {
    latitude: number;
    longitude: number;
}

export function hasRouteCoordinates(
    origin: { latitude?: number; longitude?: number },
    destination: { latitude?: number; longitude?: number }
): boolean {
    return (
        typeof origin.latitude === 'number' &&
        typeof origin.longitude === 'number' &&
        typeof destination.latitude === 'number' &&
        typeof destination.longitude === 'number'
    );
}

/** Advance toward destination by at most `metersStep` meters along a geodesic. */
export function advanceAlongRoute(
    current: GeoCoordinate,
    destination: GeoCoordinate,
    metersStep: number
): GeoCoordinate {
    const remainingMeters = getDistance(current, destination);
    if (remainingMeters <= metersStep) {
        return { latitude: destination.latitude, longitude: destination.longitude };
    }

    const bearing = getGreatCircleBearing(current, destination);
    const next = computeDestinationPoint(current, metersStep, bearing);
    return { latitude: next.latitude, longitude: next.longitude };
}
