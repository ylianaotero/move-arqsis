import { Request, Response, Router } from 'express';
import express from 'express';
import { requireRole } from '@move/shared/infrastructure';
import { Role } from '../../domain/User';
import { UserRepository } from '../../domain/User';
import { RequestHandler } from 'express';
export function createUsersRouter(userRepository: UserRepository, authMiddleware: RequestHandler[]): Router {
    const usersRouter = Router();
    usersRouter.use(express.json());

    // Protect all routes in this router with Auth0 JWT and require Administrator role
    usersRouter.use(authMiddleware);
    usersRouter.use(requireRole([Role.Administrator]) as any);

usersRouter.get('/', async (_req: Request, res: Response) => {
    const users = await userRepository.findAll();
    res.status(200).json(users);
});

usersRouter.post('/', async (req: Request, res: Response) => {
    const { name, email, birthdate, phone, role } = req.body;

    if (!name || !email || !birthdate || !phone || !role) {
        res.status(400).json({ error: 'Missing required fields' });
        return;
    }

    const existing = await userRepository.findByEmail(email);
    if (existing) {
        res.status(409).json({ error: 'User already exists' });
        return;
    }

    const newUser = {
        id: Math.random().toString(36).substring(2, 9),
        name,
        email,
        birthdate,
        phone,
        role: role as Role,
        isActive: true
    };

    await userRepository.save(newUser);
    res.status(201).json({ message: 'User created locally', user: { id: newUser.id, email: newUser.email, role: newUser.role } });
});

usersRouter.put('/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const updates = req.body;

    const updated = await userRepository.update(id, updates);
    if (!updated) {
        res.status(404).json({ error: 'User not found' });
        return;
    }

    res.status(200).json(updated);
});

usersRouter.delete('/:id', async (req: Request, res: Response) => {
    const { id } = req.params;

    const success = await userRepository.softDelete(id);
    if (!success) {
        res.status(404).json({ error: 'User not found' });
        return;
    }

    res.status(200).json({ message: 'User deactivated successfully' });
});

    return usersRouter;
}