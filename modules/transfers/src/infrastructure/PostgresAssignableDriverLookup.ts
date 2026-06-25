import type { Pool } from 'pg';
import { Role } from '@move/shared/domain';

import type {
    AssignableDriver,
    AssignableDriverLookup,
} from '../application/ports/AssignableDriverLookup';

interface UserRow {
    id: string;
    name: string;
    role: string;
    is_active: boolean;
}

export class PostgresAssignableDriverLookup implements AssignableDriverLookup {
    constructor(private readonly pool: Pool) {}

    async findById(driverId: string): Promise<AssignableDriver | null> {
        const result = await this.pool.query<UserRow>(
            `SELECT id, name, role, is_active
             FROM users
             WHERE id = $1`,
            [driverId]
        );

        if (result.rows.length === 0) {
            return null;
        }

        const row = result.rows[0];
        return {
            id: row.id,
            name: row.name,
            role: row.role as Role,
            isActive: row.is_active,
        };
    }
}
