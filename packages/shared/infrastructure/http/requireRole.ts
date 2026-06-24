import { Request, Response, NextFunction } from 'express';
import { Role } from '../../domain/Role';

/**
 * Middleware to restrict route access to specific roles.
 * Expects the API Gateway to have injected `x-user-id` and `x-user-role` headers.
 * Implements security auditing (R6) by logging authorized and unauthorized access.
 */
export const requireRole = (allowedRoles: Role[]) => {
    return (req: Request, res: Response, next: NextFunction): void => {
        // Support both downstream services (headers) and the Gateway itself (localUser)
        const localUser = (req as any).localUser;
        const userId = req.headers['x-user-id'] as string || localUser?.id;
        const userRole = req.headers['x-user-role'] as Role || localUser?.role;

        if (!userId || !userRole) {
            console.warn(`[AUDIT] Unauthenticated access attempt on ${req.method} ${req.originalUrl}`);
            res.status(401).json({ error: 'Unauthenticated: Missing user identity' });
            return;
        }

        if (!allowedRoles.includes(userRole) && userRole !== Role.Sysadmin) {
            console.warn(`[AUDIT] Unauthorized access attempt by User ${userId} (Role: ${userRole}) on ${req.method} ${req.originalUrl}. Requires: ${allowedRoles.join(', ')}`);
            res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
            return;
        }

        console.log(`[AUDIT] Authorized access by User ${userId} (Role: ${userRole}) on ${req.method} ${req.originalUrl}`);
        next();
    };
};
