export function authHeaders(role, userId) {
    return {
        'Content-Type': 'application/json',
        'x-user-id': userId,
        'x-user-role': role,
    };
}

export function operatorHeaders() {
    return {
        'x-user-id': 'loadtest-operator',
        'x-user-role': 'Operator',
    };
}
