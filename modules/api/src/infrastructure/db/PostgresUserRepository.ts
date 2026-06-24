import { Pool } from 'pg';
import { Role, User, UserRepository } from '../../domain/User';

export class PostgresUserRepository implements UserRepository {
    constructor(private readonly pool: Pool) {}

    private mapRowToUser(row: any): User {
        return {
            id: row.id,
            name: row.name,
            email: row.email,
            birthdate: row.birthdate,
            phone: row.phone,
            role: row.role as Role,
            isActive: row.is_active
        };
    }

    async findAll(): Promise<User[]> {
        const result = await this.pool.query('SELECT * FROM api.users');
        return result.rows.map(this.mapRowToUser);
    }

    async findById(id: string): Promise<User | null> {
        const result = await this.pool.query('SELECT * FROM api.users WHERE id = $1', [id]);
        if (result.rows.length === 0) return null;
        return this.mapRowToUser(result.rows[0]);
    }

    async findByEmail(email: string): Promise<User | null> {
        const result = await this.pool.query('SELECT * FROM api.users WHERE email = $1', [email]);
        if (result.rows.length === 0) return null;
        return this.mapRowToUser(result.rows[0]);
    }

    async save(user: User): Promise<void> {
        await this.pool.query(
            `INSERT INTO api.users (id, name, email, birthdate, phone, role, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [user.id, user.name, user.email, user.birthdate, user.phone, user.role, user.isActive]
        );
    }

    async update(id: string, updates: Partial<User>): Promise<User | null> {
        const user = await this.findById(id);
        if (!user) return null;

        const updatedUser = { ...user, ...updates };

        await this.pool.query(
            `UPDATE api.users
             SET name = $1, email = $2, birthdate = $3, phone = $4, role = $5, is_active = $6
             WHERE id = $7`,
            [
                updatedUser.name,
                updatedUser.email,
                updatedUser.birthdate,
                updatedUser.phone,
                updatedUser.role,
                updatedUser.isActive,
                id
            ]
        );

        return updatedUser;
    }

    async softDelete(id: string): Promise<boolean> {
        const result = await this.pool.query(
            'UPDATE api.users SET is_active = false WHERE id = $1 RETURNING id',
            [id]
        );
        return result.rowCount ? result.rowCount > 0 : false;
    }
}
