import axios from 'axios';

import type { Logger } from '@move/shared/application';
import { logExternalCall, type MoveMetricsRegistry } from '@move/shared/infrastructure';

export interface Auth0ClientOptions {
    logger?: Logger;
    metrics?: MoveMetricsRegistry;
}

export class Auth0Client {
    private domain = process.env.AUTH0_DOMAIN || '';
    private clientId = process.env.AUTH0_CLIENT_ID || '';
    private clientSecret = process.env.AUTH0_CLIENT_SECRET || '';
    private audience = process.env.AUTH0_AUDIENCE || '';

    constructor(private readonly options: Auth0ClientOptions = {}) {
        if (!this.domain) {
            if (this.options.logger) {
                this.options.logger.warn({ target: 'auth0' }, 'AUTH0_DOMAIN is not set');
            } else {
                console.warn('WARN: AUTH0_DOMAIN is not set.');
            }
        }
    }

    /**
     * Registers a new user via Auth0 Management API or DB Connections Signup.
     */
    async signup(email: string, password: string): Promise<any> {
        return this.callAuth0('signup', async () => {
            const response = await axios.post(`https://${this.domain}/dbconnections/signup`, {
                client_id: this.clientId,
                email,
                password,
                connection: 'Username-Password-Authentication',
            });
            return response.data;
        }, (error: any) => {
            throw new Error('Failed to register user in Auth0');
        });
    }

    /**
     * Authenticates a user via Resource Owner Password flow.
     */
    async login(
        email: string,
        password: string
    ): Promise<{ access_token: string; id_token?: string; expires_in: number }> {
        return this.callAuth0('login', async () => {
            const response = await axios.post(`https://${this.domain}/oauth/token`, {
                grant_type: 'password',
                username: email,
                password,
                client_id: this.clientId,
                client_secret: this.clientSecret,
                audience: this.audience,
                scope: 'openid profile email',
            });
            return response.data;
        }, () => {
            throw new Error('Invalid credentials');
        });
    }

    private async callAuth0<T>(
        operation: string,
        fn: () => Promise<T>,
        mapError: (error: unknown) => never
    ): Promise<T> {
        try {
            if (this.options.logger && this.options.metrics) {
                return await logExternalCall(
                    this.options.logger,
                    this.options.metrics,
                    { target: 'auth0', operation },
                    fn
                );
            }
            return await fn();
        } catch (error: any) {
            const details = error.response?.data || error.message;
            if (this.options.logger) {
                this.options.logger.error(
                    { target: 'auth0', operation, err: details },
                    'Auth0 request failed'
                );
            } else {
                console.error(`Auth0 ${operation} failed:`, details);
            }
            mapError(error);
        }
    }
}

export const auth0Client = new Auth0Client();
