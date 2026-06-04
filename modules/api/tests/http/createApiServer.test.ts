import { AddressInfo } from 'net';
import type { Server } from 'http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MoveCategory } from '@move/shared/domain';

import { createApiServer } from '../../src/http/createApiServer';
import { createBookingsModule } from '../../src/bootstrap/bookingsModule';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

let server: Server;
let baseUrl: string;

function futureIsoDate(): string {
    return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
}

beforeEach(async () => {
    const bookingsModule = await createBookingsModule({ categories: CATEGORIES, strategyId: 'keyword' });
    server = await createApiServer({ bookingsModule });
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
    });
});

describe('createApiServer', () => {
    it('creates an individual booking through POST /bookings/individual', async () => {
        const response = await fetch(`${baseUrl}/bookings/individual`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                customerId: 'cust-1',
                origin: 'Centro',
                destination: 'Pocitos',
                date: futureIsoDate(),
                goods: [{ description: 'dos monitores' }],
            }),
        });

        const body = await response.json();

        expect(response.status).toBe(201);
        expect(body).toMatchObject({
            customerId: 'cust-1',
            origin: 'Centro',
            destination: 'Pocitos',
            inferredCategoryId: '56',
            inferredCategoryName: 'Monitores de Computadora',
            status: 'READY_FOR_PAYMENT',
        });
        expect(body.goods).toEqual([
            { description: 'dos monitores', categoryId: '56', categoryName: 'Monitores de Computadora' },
        ]);
        expect(body.id).toEqual(expect.any(String));
        expect(body.createdAt).toEqual(expect.any(String));
    });

    it('returns 400 for validation errors', async () => {
        const response = await fetch(`${baseUrl}/bookings/individual`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                customerId: 'cust-1',
                origin: '',
                destination: 'Pocitos',
                date: '2020-01-01T00:00:00.000Z',
                goods: [],
            }),
        });

        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toContain('Invalid booking');
        expect(body.details.length).toBeGreaterThanOrEqual(3);
    });

    it('returns 400 for malformed JSON', async () => {
        const response = await fetch(`${baseUrl}/bookings/individual`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{',
        });

        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toBe('Request body must be valid JSON');
    });

    it('returns 404 for unknown routes', async () => {
        const response = await fetch(`${baseUrl}/unknown`);

        expect(response.status).toBe(404);
    });

    it('returns 405 for unsupported methods on /bookings/individual', async () => {
        const response = await fetch(`${baseUrl}/bookings/individual`);

        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('POST');
    });
});
