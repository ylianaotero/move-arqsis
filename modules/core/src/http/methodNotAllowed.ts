import type { Response } from 'express';

/** Responds with 405 and an RFC 7231 Allow header listing permitted methods. */
export function methodNotAllowed(res: Response, allowedMethods: string[]): void {
    res.setHeader('Allow', allowedMethods.join(', '));
    res.status(405).json({ error: 'Method not allowed' });
}
