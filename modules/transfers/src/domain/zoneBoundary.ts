import type { GeoJsonPolygon } from './Zone';

/** One corner of the zone outline (HTTP / F9 admin API). */
export interface ZoneBoundaryVertex {
    longitude: number;
    latitude: number;
}

type LonLatPosition = [number, number];

/**
 * Converts user facing vertices to GeoJSON for persistence and Turf.
 * Closes the ring when the client omits the repeated first vertex.
 */
export function boundaryVerticesToGeoJsonPolygon(
    boundaryVertices: readonly ZoneBoundaryVertex[]
): GeoJsonPolygon {
    assertValid(validateBoundaryVertices(boundaryVertices));

    const positions = boundaryVertices.map(vertexToPosition);
    const closedRing = closeRing(positions);

    return {
        type: 'Polygon',
        coordinates: [closedRing],
    };
}

/** Converts stored GeoJSON back to the API format. */
export function geoJsonPolygonToBoundaryVertices(
    geoJsonPolygon: GeoJsonPolygon
): ZoneBoundaryVertex[] {
    assertValid(validateGeoJsonPolygon(geoJsonPolygon));

    const outerRing = geoJsonPolygon.coordinates[0] ?? [];
    const boundaryWithoutClosingPoint = removeClosingVertex(outerRing);

    return boundaryWithoutClosingPoint.map(positionToVertex);
}

export function validateBoundaryVertices(boundaryVertices: unknown): string[] {
    if (!Array.isArray(boundaryVertices)) {
        return ['boundaryVertices must be an array.'];
    }

    if (boundaryVertices.length < 3) {
        return ['boundaryVertices must contain at least three points.'];
    }

    return boundaryVertices.flatMap((vertex, index) => validateBoundaryVertex(vertex, index));
}

export function validateGeoJsonPolygon(value: unknown): string[] {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return ['stored polygon must be a GeoJSON Polygon object.'];
    }

    const polygon = value as GeoJsonPolygon;
    if (polygon.type !== 'Polygon') {
        return ['stored polygon.type must be "Polygon".'];
    }

    const outerRing = polygon.coordinates?.[0];
    if (!Array.isArray(outerRing) || outerRing.length < 4) {
        return ['stored polygon outer ring must contain at least four positions (closed polygon).'];
    }

    const invalidPosition = outerRing.find((position) => !isLonLatPair(position));
    if (invalidPosition !== undefined) {
        return ['stored polygon coordinates must be [longitude, latitude] number pairs.'];
    }

    if (!ringIsClosed(outerRing)) {
        return ['stored polygon outer ring must be closed (first and last position must match).'];
    }

    return [];
}

function validateBoundaryVertex(vertex: unknown, index: number): string[] {
    if (typeof vertex !== 'object' || vertex === null || Array.isArray(vertex)) {
        return [`boundaryVertices[${index}] must be an object with longitude and latitude.`];
    }

    const { longitude, latitude } = vertex as Partial<ZoneBoundaryVertex>;
    const errors: string[] = [];

    if (typeof longitude !== 'number' || !Number.isFinite(longitude)) {
        errors.push(`boundaryVertices[${index}].longitude must be a finite number.`);
    }
    if (typeof latitude !== 'number' || !Number.isFinite(latitude)) {
        errors.push(`boundaryVertices[${index}].latitude must be a finite number.`);
    }

    return errors;
}

function vertexToPosition(vertex: ZoneBoundaryVertex): LonLatPosition {
    return [vertex.longitude, vertex.latitude];
}

function positionToVertex(position: number[]): ZoneBoundaryVertex {
    return { longitude: position[0]!, latitude: position[1]! };
}

function closeRing(positions: LonLatPosition[]): LonLatPosition[] {
    return ringIsClosed(positions) ? positions : [...positions, positions[0]!];
}

/** GeoJSON repeats the first point at the end; API responses list each corner once. */
function removeClosingVertex(ring: number[][]): number[][] {
    if (!ringIsClosed(ring)) {
        return ring;
    }
    return ring.slice(0, -1);
}

function ringIsClosed(ring: readonly number[][]): boolean {
    const first = ring[0];
    const last = ring[ring.length - 1];
    return (
        first !== undefined &&
        last !== undefined &&
        first[0] === last[0] &&
        first[1] === last[1]
    );
}

function isLonLatPair(value: unknown): value is LonLatPosition {
    return (
        Array.isArray(value) &&
        value.length >= 2 &&
        typeof value[0] === 'number' &&
        Number.isFinite(value[0]) &&
        typeof value[1] === 'number' &&
        Number.isFinite(value[1])
    );
}

function assertValid(errors: string[]): void {
    if (errors.length > 0) {
        throw new Error(errors.join('; '));
    }
}
