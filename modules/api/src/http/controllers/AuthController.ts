import { Request, Response, Router } from 'express';
import { auth0Client } from '../../infrastructure/auth0/Auth0Client';
import { Role, UserRepository } from '../../domain/User';

import express from 'express';
export function createAuthRouter(userRepository: UserRepository): Router {
    const authRouter = Router();

// To be able to parse JSON body
authRouter.use(express.json());

authRouter.post('/login', async (req: Request, res: Response) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
    }

    try {
        const tokenData = await auth0Client.login(email, password);
        
        // Audit log success (R6)
        console.log(`[AUDIT] Successful login for user: ${email}`);

        res.status(200).json(tokenData);
    } catch (error: any) {
        // Audit log failure (R6)
        console.warn(`[AUDIT] Failed login attempt for user: ${email}. Reason: ${error.message}`);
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
        // Check if user already exists locally
        const existingLocal = await userRepository.findByEmail(email);
        if (existingLocal) {
            res.status(409).json({ error: 'User already exists locally' });
            return;
        }

        // 1. Create in Auth0
        await auth0Client.signup(email, password);

        // 2. Create locally
        const newUser = {
            id: Math.random().toString(36).substring(2, 9),
            name,
            email,
            password,
            birthdate,
            phone,
            role: assignedRole,
            isActive: true
        };

        await userRepository.save(newUser);

        console.log(`[AUDIT] User registered successfully: ${email}`);
        res.status(201).json({ message: 'User registered successfully', user: { id: newUser.id, email: newUser.email, role: newUser.role } });

    } catch (error: any) {
        console.error(`[AUDIT] Failed registration for ${email}:`, error.message);
        res.status(400).json({ error: error.message || 'Registration failed' });
    }
});

authRouter.post('/logout', (req: Request, res: Response) => {
    // Stateless JWTs mean we just log the action, maybe the client discards the token
    const email = req.body.email || 'unknown';
    console.log(`[AUDIT] Logout requested for user: ${email}`);
    res.status(200).json({ message: 'Logged out successfully' });
});

    return authRouter;
}