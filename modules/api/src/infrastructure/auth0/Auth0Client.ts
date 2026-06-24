import axios from 'axios';

export class Auth0Client {
    private domain = process.env.AUTH0_DOMAIN || '';
    private clientId = process.env.AUTH0_CLIENT_ID || '';
    private clientSecret = process.env.AUTH0_CLIENT_SECRET || '';
    private audience = process.env.AUTH0_AUDIENCE || '';

    constructor() {
        if (!this.domain) {
            console.warn('WARN: AUTH0_DOMAIN is not set.');
        }
    }

    /**
     * Registers a new user via Auth0 Management API or DB Connections Signup.
     */
    async signup(email: string, password: string): Promise<any> {
        try {
            const response = await axios.post(`https://${this.domain}/dbconnections/signup`, {
                client_id: this.clientId,
                email,
                password,
                connection: 'Username-Password-Authentication'
            });
            return response.data;
        } catch (error: any) {
            console.error('Auth0 signup failed:', error.response?.data || error.message);
            throw new Error('Failed to register user in Auth0');
        }
    }

    /**
     * Authenticates a user via Resource Owner Password flow.
     */
    async login(email: string, password: string): Promise<{ access_token: string; id_token?: string; expires_in: number }> {
        try {
            const response = await axios.post(`https://${this.domain}/oauth/token`, {
                grant_type: 'password',
                username: email,
                password,
                client_id: this.clientId,
                client_secret: this.clientSecret,
                audience: this.audience,
                scope: 'openid profile email'
            });
            return response.data;
        } catch (error: any) {
            console.error('Auth0 login failed:', error.response?.data || error.message);
            throw new Error('Invalid credentials');
        }
    }
}

export const auth0Client = new Auth0Client();
