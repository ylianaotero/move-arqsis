import { Request, Response, NextFunction } from 'express';
import { expressjwt, GetVerificationKey } from 'express-jwt';
import jwksRsa from 'jwks-rsa';

const domain = process.env.AUTH0_DOMAIN || 'example.auth0.com';

// 1. Validate JWT from Auth0
export const validateJwt = expressjwt({
    secret: jwksRsa.expressJwtSecret({
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 5,
        jwksUri: `https://${domain}/.well-known/jwks.json`
    }) as GetVerificationKey,
    audience: process.env.AUTH0_AUDIENCE, // optional, depending on how Auth0 is configured
    issuer: `https://${domain}/`,
    algorithms: ['RS256']
});

// 2. Load Local User and check if active
import { UserRepository } from '../../domain/User';
import { RequestHandler } from 'express';

export const createAuthMiddleware = (userRepository: UserRepository): RequestHandler[] => {
    const loadLocalUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        // express-jwt v8 puts the decoded token payload on req.auth by default
        const auth = (req as any).auth;
        if (!auth) {
            res.status(401).json({ error: 'No auth context found' });
            return;
        }

        // We use email from the token to find the user in our local DB
        // Or if email is not in the token, we might need to rely on the 'sub' and map it.
        // For this assignment, assuming email is present in the JWT or we match by 'sub'.
        // Auth0 usually provides 'email' if requested in scope and it's an id_token, 
        // but for access_tokens we usually need a custom claim via Auth0 Actions.
        const email = auth.email || auth['email'];

        let localUser = null;
        if (email) {
            localUser = await userRepository.findByEmail(email);
        }

        if (!localUser) {
            console.warn(`Unauthorized access attempt: user not found locally (email: ${email})`);
            res.status(401).json({ error: 'User not registered locally' });
            return;
        }

        if (!localUser.isActive) {
            console.warn(`Unauthorized access attempt: user is inactive (email: ${email})`);
            res.status(403).json({ error: 'User account is deactivated' });
            return;
        }

        // Attach local user context
        (req as any).localUser = localUser;

        next();
    } catch (error) {
        console.error('Error loading local user:', error);
        res.status(500).json({ error: 'Internal server error during authorization' });
    }
};

// Combined middleware
    return [validateJwt, loadLocalUser as RequestHandler];
};
