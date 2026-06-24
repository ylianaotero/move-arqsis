import { Role } from '../../domain/Role';

export function authHeaders(role: Role, userId = 'test-user'): Record<string, string> {
    return { 'x-user-id': userId, 'x-user-role': role };
}

export function jsonAuthHeaders(role: Role, userId?: string): Record<string, string> {
    return { 'Content-Type': 'application/json', ...authHeaders(role, userId) };
}
