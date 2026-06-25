import { Request, Response, Router } from 'express';
import express from 'express';

import type { Logger } from '@move/shared/application';
import { Auth0Client } from '../../infrastructure/auth0/Auth0Client';
import { Role, UserRepository } from '../../domain/User';

export interface CreateAuthRouterOptions {
    logger?: Logger;
    auth0Client?: Auth0Client;
}

export function createAuthRouter(
    userRepository: UserRepository,
    options: CreateAuthRouterOptions = {}
): Router {
    const authRouter = Router();
    const logger = options.logger;
    const auth0 = options.auth0Client ?? new Auth0Client();

    authRouter.use(express.json());

    authRouter.post('/login', async (req: Request, res: Response) => {
        const { email, password } = req.body;

        if (!email || !password) {
            res.status(400).json({ error: 'Email and password are required' });
            return;
        }

        try {
            const tokenData = await auth0.login(email, password);
            logger?.info({ email, action: 'login', outcome: 'success' }, 'audit');
            res.status(200).json(tokenData);
        } catch (error: any) {
            logger?.warn(
                { email, action: 'login', outcome: 'failure', reason: error.message },
                'audit'
            );
            res.status(401).json({ error: 'Invalid credentials' });
        }
    });

    authRouter.post('/register', async (req: Request, res: Response) => {
        const { name, email, password, birthdate, phone, role } = req.body;

        if (!name || !email || !password || !birthdate || !phone) {
            res.status(400).json({ error: 'Missing required fields' });
            return;
        }

        const assignedRole = role === Role.Company ? Role.Company : Role.Individual;

        try {
            const existingLocal = await userRepository.findByEmail(email);
            if (existingLocal) {
                res.status(409).json({ error: 'User already exists locally' });
                return;
            }

            await auth0.signup(email, password);

            const newUser = {
                id: Math.random().toString(36).substring(2, 9),
                name,
                email,
                password,
                birthdate,
                phone,
                role: assignedRole,
                isActive: true,
            };

            await userRepository.save(newUser);
            logger?.info({ email, action: 'register', outcome: 'success' }, 'audit');
            res.status(201).json({
                message: 'User registered successfully',
                user: { id: newUser.id, email: newUser.email, role: newUser.role },
            });
        } catch (error: any) {
            logger?.error(
                { email, action: 'register', outcome: 'failure', reason: error.message },
                'audit'
            );
            res.status(400).json({ error: error.message || 'Registration failed' });
        }
    });

    authRouter.post('/logout', (req: Request, res: Response) => {
        const email = req.body.email || 'unknown';
        logger?.info({ email, action: 'logout' }, 'audit');
        res.status(200).json({ message: 'Logged out successfully' });
    });

    return authRouter;
}
