export interface ZoneSummary {
    id: string;
    name: string;
    type: 'red' | 'preferential';
    polygon: {
        type: 'Polygon';
        coordinates: number[][][];
    };
}

export interface ZoneCatalog {
    listZones(): Promise<ZoneSummary[]>;
}
