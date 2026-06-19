import { AddressInfo } from 'net';
import { createServer, type Server } from 'http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTransfersApp } from '../../src/http/createTransfersServer';
import { createTransfersModule } from '../../src/bootstrap/transfersModule';

let server: Server;
let baseUrl: string;

function validVehicleBody(overrides: Record<string, unknown> = {}): object {
    return {
        licensePlate: 'abc1234',
        type: 'van',
        capacity: 1500,
        available: true,
        gpsDeviceId: 'gps-001',
        customCharacteristics: { refrigerated: 'true' },
        ...overrides,
    };
}

beforeEach(async () => {
    const module = createTransfersModule();
    server = createServer(createTransfersApp(module));
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
    });
});

describe('createTransfersApp vehicles (F10)', () => {
    it('creates, lists, gets, updates and deletes vehicles', async () => {
        const createResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(validVehicleBody()),
        });
        const created = await createResponse.json();

        expect(createResponse.status).toBe(201);
        expect(created).toMatchObject({
            licensePlate: 'ABC1234',
            type: 'van',
            capacity: 1500,
            available: true,
            gpsDeviceId: 'gps-001',
            customCharacteristics: { refrigerated: 'true' },
        });
        expect(created.id).toEqual(expect.any(String));
        expect(created.createdAt).toEqual(expect.any(String));
        expect(created.updatedAt).toEqual(expect.any(String));

        const listResponse = await fetch(`${baseUrl}/transfers/vehicles`);
        const list = await listResponse.json();

        expect(listResponse.status).toBe(200);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ id: created.id, licensePlate: 'ABC1234' });

        const getResponse = await fetch(`${baseUrl}/transfers/vehicles/${created.id}`);
        const found = await getResponse.json();

        expect(getResponse.status).toBe(200);
        expect(found).toMatchObject({ id: created.id, licensePlate: 'ABC1234' });

        const updateResponse = await fetch(`${baseUrl}/transfers/vehicles/${created.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(
                validVehicleBody({
                    licensePlate: 'new9999',
                    type: 'truck',
                    capacity: 3000,
                    available: false,
                    gpsDeviceId: 'gps-010',
                    customCharacteristics: { liftGate: 'true' },
                })
            ),
        });
        const updated = await updateResponse.json();

        expect(updateResponse.status).toBe(200);
        expect(updated).toMatchObject({
            id: created.id,
            licensePlate: 'NEW9999',
            type: 'truck',
            capacity: 3000,
            available: false,
            gpsDeviceId: 'gps-010',
            customCharacteristics: { liftGate: 'true' },
        });

        const deleteResponse = await fetch(`${baseUrl}/transfers/vehicles/${created.id}`, {
            method: 'DELETE',
        });

        expect(deleteResponse.status).toBe(204);
        const emptyList = await (await fetch(`${baseUrl}/transfers/vehicles`)).json();
        expect(emptyList).toEqual([]);
    });

    it('returns 409 when creating a vehicle with a duplicate license plate', async () => {
        await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(validVehicleBody()),
        });

        const response = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(validVehicleBody({ gpsDeviceId: 'gps-002' })),
        });
        const body = await response.json();

        expect(response.status).toBe(409);
        expect(body.error).toBe('License plate is already registered.');
    });

    it('returns 409 when creating a vehicle with a duplicate GPS device', async () => {
        await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(validVehicleBody()),
        });

        const response = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(validVehicleBody({ licensePlate: 'OTHER123' })),
        });
        const body = await response.json();

        expect(response.status).toBe(409);
        expect(body.error).toBe('GPS device is already associated with another vehicle.');
    });

    it('returns 400 when creating a vehicle with invalid capacity', async () => {
        const response = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(validVehicleBody({ capacity: 0 })),
        });
        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toContain('Invalid transfers data');
        expect(body.details).toContain('capacity must be a positive number.');
    });

    it('returns 404 when a vehicle does not exist', async () => {
        const response = await fetch(`${baseUrl}/transfers/vehicles/missing-id`);

        expect(response.status).toBe(404);
    });

    it('returns 405 for unsupported methods on vehicles collection', async () => {
        const response = await fetch(`${baseUrl}/transfers/vehicles`, { method: 'PATCH' });

        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, POST');
    });
});
