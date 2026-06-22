import type { ZoneCatalog, ZoneSummary } from '../application/ports/ZoneCatalog';

interface ZoneHttpResponse {
    id: string;
    name: string;
    type: 'red' | 'preferential';
    polygon: ZoneSummary['polygon'];
}

/** Loads zones from transfers HTTP API (GeoJSON polygon from dual GET representation). */
export class HttpZoneCatalog implements ZoneCatalog {
    constructor(private readonly transfersBaseUrl: string) {}

    async listZones(): Promise<ZoneSummary[]> {
        const response = await fetch(`${this.transfersBaseUrl}/transfers/zones`);
        if (!response.ok) {
            throw new Error(`Failed to load zones from transfers (${response.status}).`);
        }

        const zones = (await response.json()) as ZoneHttpResponse[];
        return zones.map((zone) => ({
            id: zone.id,
            name: zone.name,
            type: zone.type,
            polygon: zone.polygon,
        }));
    }
}
