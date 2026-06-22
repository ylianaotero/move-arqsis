import type { Zone } from '../../domain/Zone';

export interface ZoneRepository {
    list(): Promise<Zone[]>;
    findById(id: string): Promise<Zone | null>;
    save(zone: Zone): Promise<void>;
    delete(id: string): Promise<boolean>;
}
