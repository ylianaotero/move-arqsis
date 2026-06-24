import { Role } from '@move/shared/domain';

export { Role };

export interface User {
    id: string;
    name: string;
    email: string;
    birthdate: string; // Format: yyyy-MM-dd
    phone: string;
    role: Role;
    isActive: boolean;
}

export interface UserRepository {
    findAll(): Promise<User[]>;
    findById(id: string): Promise<User | null>;
    findByEmail(email: string): Promise<User | null>;
    save(user: User): Promise<void>;
    update(id: string, user: Partial<User>): Promise<User | null>;
    softDelete(id: string): Promise<boolean>;
}
