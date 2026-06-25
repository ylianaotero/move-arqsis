import type { ZoneRepository } from '../application/ports/ZoneRepository';
import type { Zone } from '../domain/Zone';

export class InMemoryZoneRepository implements ZoneRepository {
    private readonly zonesById = new Map<string, Zone>();

    constructor(seed: Zone[] = []) {
        for (const zone of seed) {
            this.save(zone);
        }
    }

    async list(): Promise<Zone[]> {
        return Array.from(this.zonesById.values());
    }

    async findById(id: string): Promise<Zone | null> {
        return this.zonesById.get(id) ?? null;
    }

    async save(zone: Zone): Promise<void> {
        this.zonesById.set(zone.id, { ...zone, polygon: clonePolygon(zone.polygon) });
    }

    async delete(id: string): Promise<boolean> {
        return this.zonesById.delete(id);
    }
}

function clonePolygon(polygon: Zone['polygon']): Zone['polygon'] {
    return {
        type: polygon.type,
        coordinates: polygon.coordinates.map((ring) => ring.map((position) => [...position] as [number, number])),
    };
}
