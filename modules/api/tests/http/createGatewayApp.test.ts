import { AddressInfo } from 'net';
import { createServer, type Server } from 'http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { UserRepository } from '../../src/domain/User';

vi.mock('../../src/infrastructure/auth0/Auth0Middleware', () => ({
    createAuthMiddleware: () => [(_req: unknown, _res: unknown, next: () => void) => next()],
}));

import { createGatewayApp } from '../../src/createGatewayApp';

const stubUserRepository: UserRepository = {
    findAll: async () => [],
    findById: async () => null,
    findByEmail: async () => null,
    save: async () => { },
    update: async () => null,
    softDelete: async () => false,
};

let server: Server;
let baseUrl: string;

beforeEach(async () => {
    const app = createGatewayApp(
        {
            core: 'http://127.0.0.1:3000',
            transfers: 'http://127.0.0.1:3100',
            telemetry: 'http://127.0.0.1:3200',
            payments: 'http://127.0.0.1:3300',
        },
        stubUserRepository
    ).app;
    server = createServer(app);
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
    await close(server);
});

describe('createGatewayApp', () => {
    it('answers its own health check without touching upstreams', async () => {
        const response = await fetch(`${baseUrl}/health`);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'ok', service: 'api-gateway' });
    });

    it('returns 404 for unknown paths', async () => {
        const response = await fetch(`${baseUrl}/unknown`);
        expect(response.status).toBe(404);
    });

    it('forwards core routes preserving the original path prefix', async () => {
        const receivedPaths: string[] = [];
        const coreUpstream = createServer((req, res) => {
            receivedPaths.push(req.url ?? '');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify([{ id: '56', nameEs: 'Monitores' }]));
        });
        const corePort = await listen(coreUpstream);

        const gatewayServer = createServer(
            createGatewayApp(
                {
                    core: `http://127.0.0.1:${corePort}`,
                    transfers: 'http://127.0.0.1:3100',
                    telemetry: 'http://127.0.0.1:3200',
                    payments: 'http://127.0.0.1:3300',
                },
                stubUserRepository
            ).app
        );
        const gatewayPort = await listen(gatewayServer);

        try {
            const response = await fetch(
                `http://127.0.0.1:${gatewayPort}/catalog/categories?includeRules=true`
            );

            expect(response.status).toBe(200);
            expect(await response.json()).toEqual([{ id: '56', nameEs: 'Monitores' }]);
            expect(receivedPaths).toEqual(['/catalog/categories?includeRules=true']);
        } finally {
            await close(gatewayServer);
            await close(coreUpstream);
        }
    });
});

async function listen(serverToListen: Server): Promise<number> {
    await new Promise<void>((resolve) => {
        serverToListen.listen(0, '127.0.0.1', resolve);
    });
    const address = serverToListen.address() as AddressInfo;
    return address.port;
}

function close(serverToClose: Server): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        serverToClose.close((err) => (err ? reject(err) : resolve()));
    });
}
