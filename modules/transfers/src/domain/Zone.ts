export enum ZoneType {
    Red = 'red',
    Preferential = 'preferential',
}

/** GeoJSON Polygon (RFC 7946) persisted in JSONB; built from {@link ZoneBoundaryVertex}. */
export interface GeoJsonPolygon {
    type: 'Polygon';
    coordinates: number[][][];
}

export interface Zone {
    id: string;
    name: string;
    type: ZoneType;
    polygon: GeoJsonPolygon;
    createdAt: Date;
    updatedAt: Date;
}
