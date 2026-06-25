import type { Role } from '@move/shared/domain';

export interface AssignableDriver {
    id: string;
    name: string;
    role: Role;
    isActive: boolean;
}

export interface AssignableDriverLookup {
    findById(driverId: string): Promise<AssignableDriver | null>;
}
