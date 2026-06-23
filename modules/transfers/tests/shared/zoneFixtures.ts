import { ZoneType, type GeoJsonPolygon } from '../../src/domain/Zone';
import type { ZoneBoundaryVertex } from '../../src/domain/zoneBoundary';
import { boundaryVerticesToGeoJsonPolygon } from '../../src/domain/zoneBoundary';

export const VALID_BOUNDARY_VERTICES: ZoneBoundaryVertex[] = [
    { longitude: -56.18, latitude: -34.9 },
    { longitude: -56.19, latitude: -34.9 },
    { longitude: -56.19, latitude: -34.89 },
    { longitude: -56.18, latitude: -34.89 },
];

export const VALID_POLYGON: GeoJsonPolygon = boundaryVerticesToGeoJsonPolygon(
    VALID_BOUNDARY_VERTICES
);

export function validZoneBody(overrides: Record<string, unknown> = {}): object {
    return {
        name: 'Zona roja centro',
        type: ZoneType.Red,
        boundaryVertices: VALID_BOUNDARY_VERTICES,
        ...overrides,
    };
}
