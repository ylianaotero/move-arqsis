import http from 'k6/http';
import { fail } from 'k6';

/** Headers for direct core access (no gateway JWT). */
export function authHeaders(role, userId) {
    return {
        'Content-Type': 'application/json',
        'x-user-id': userId,
        'x-user-role': role,
    };
}

/** @deprecated Use bearerAuthHeaders after setup() when hitting the gateway (:8080). */
export function operatorHeaders() {
    return {
        'x-user-id': 'loadtest-operator',
        'x-user-role': 'Operator',
    };
}

export function bearerAuthHeaders(accessToken) {
    return {
        Authorization: `Bearer ${accessToken}`,
    };
}

/**
 * Logs in a seed user via POST /auth/login (Auth0 ROPG).
 * Requires MOVE_AUTH_PASSWORD (same as Postman/Newman).
 */
export function loginAccessToken(baseUrl, email) {
    const password = __ENV.MOVE_AUTH_PASSWORD;
    if (!password) {
        fail(
            'MOVE_AUTH_PASSWORD is required for k6 against the gateway. ' +
                'Export it from modules/api/.env (see deployment/README.md).'
        );
    }

    const response = http.post(
        `${baseUrl.replace(/\/$/, '')}/auth/login`,
        JSON.stringify({ email, password }),
        { headers: { 'Content-Type': 'application/json' } }
    );

    if (response.status !== 200) {
        fail(`Login failed for ${email}: HTTP ${response.status} ${response.body}`);
    }

    const body = response.json();
    if (!body.access_token) {
        fail(`Login for ${email} returned no access_token`);
    }

    return body.access_token;
}
