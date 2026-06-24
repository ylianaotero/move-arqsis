import { AddressInfo } from 'net';
import { createServer, type Server } from 'http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTransfersApp } from '../../src/http/createTransfersServer';
import { createTransfersModule, type TransfersModule } from '../../src/bootstrap/transfersModule';
import { ZoneType } from '../../src/domain/Zone';
import type { BookingCategorySnapshot } from '@move/shared/domain';
import { Role } from '@move/shared/domain';
import { authHeaders, jsonAuthHeaders } from '../../../../packages/shared/tests/helpers/httpAuth';
import { VALID_BOUNDARY_VERTICES, VALID_POLYGON, validZoneBody } from '../shared/zoneFixtures';

let server: Server;
let baseUrl: string;
let transfersModule: TransfersModule;

function defaultCategories(
    categoryId = '56',
    overrides: Partial<BookingCategorySnapshot> = {}
): BookingCategorySnapshot[] {
    return [
        {
            categoryId,
            requiresRefrigeration: false,
            allowedVehicleTypes: [],
            generatesAlerts: false,
            ...overrides,
        },
    ];
}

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
    transfersModule = createTransfersModule();
    server = createServer(createTransfersApp(transfersModule));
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
            headers: jsonAuthHeaders(Role.Administrator),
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

        const listResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            headers: authHeaders(Role.Operator),
        });
        const list = await listResponse.json();

        expect(listResponse.status).toBe(200);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ id: created.id, licensePlate: 'ABC1234' });

        const getResponse = await fetch(`${baseUrl}/transfers/vehicles/${created.id}`, {
            headers: authHeaders(Role.Operator),
        });
        const found = await getResponse.json();

        expect(getResponse.status).toBe(200);
        expect(found).toMatchObject({ id: created.id, licensePlate: 'ABC1234' });

        const updateResponse = await fetch(`${baseUrl}/transfers/vehicles/${created.id}`, {
            method: 'PUT',
            headers: jsonAuthHeaders(Role.Administrator),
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
            headers: authHeaders(Role.Administrator),
        });

        expect(deleteResponse.status).toBe(204);
        const emptyList = await (
            await fetch(`${baseUrl}/transfers/vehicles`, { headers: authHeaders(Role.Operator) })
        ).json();
        expect(emptyList).toEqual([]);
    });

    it('returns 409 when creating a vehicle with a duplicate license plate', async () => {
        await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody()),
        });

        const response = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody({ gpsDeviceId: 'gps-002' })),
        });
        const body = await response.json();

        expect(response.status).toBe(409);
        expect(body.error).toBe('License plate is already registered.');
    });

    it('returns 409 when creating a vehicle with a duplicate GPS device', async () => {
        await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody()),
        });

        const response = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody({ licensePlate: 'OTHER123' })),
        });
        const body = await response.json();

        expect(response.status).toBe(409);
        expect(body.error).toBe('GPS device is already associated with another vehicle.');
    });

    it('returns 400 when creating a vehicle with invalid capacity', async () => {
        const response = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody({ capacity: 0 })),
        });
        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toContain('Invalid transfers data');
        expect(body.details).toContain('capacity must be a positive number.');
    });

    it('returns 404 when a vehicle does not exist', async () => {
        const response = await fetch(`${baseUrl}/transfers/vehicles/missing-id`, {
            headers: authHeaders(Role.Operator),
        });

        expect(response.status).toBe(404);
    });

    it('returns 405 for unsupported methods on vehicles collection', async () => {
        const response = await fetch(`${baseUrl}/transfers/vehicles`, { method: 'PATCH' });

        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, POST');
    });
});

describe('createTransfersApp zones (F9)', () => {
    it('creates, lists, gets, updates and deletes zones', async () => {
        const createResponse = await fetch(`${baseUrl}/transfers/zones`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validZoneBody()),
        });
        const created = await createResponse.json();

        expect(createResponse.status).toBe(201);
        expect(created).toMatchObject({
            name: 'Zona roja centro',
            type: ZoneType.Red,
            boundaryVertices: VALID_BOUNDARY_VERTICES,
            polygon: VALID_POLYGON,
        });
        expect(created.id).toEqual(expect.any(String));
        expect(created.createdAt).toEqual(expect.any(String));
        expect(created.updatedAt).toEqual(expect.any(String));

        const listResponse = await fetch(`${baseUrl}/transfers/zones`, {
            headers: authHeaders(Role.Operator),
        });
        const list = await listResponse.json();

        expect(listResponse.status).toBe(200);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ id: created.id, name: 'Zona roja centro' });

        const getResponse = await fetch(`${baseUrl}/transfers/zones/${created.id}`, {
            headers: authHeaders(Role.Operator),
        });
        const found = await getResponse.json();

        expect(getResponse.status).toBe(200);
        expect(found).toMatchObject({ id: created.id, type: ZoneType.Red });

        const updateResponse = await fetch(`${baseUrl}/transfers/zones/${created.id}`, {
            method: 'PUT',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(
                validZoneBody({
                    name: 'Zona preferente puerto',
                    type: ZoneType.Preferential,
                })
            ),
        });
        const updated = await updateResponse.json();

        expect(updateResponse.status).toBe(200);
        expect(updated).toMatchObject({
            id: created.id,
            name: 'Zona preferente puerto',
            type: ZoneType.Preferential,
        });

        const deleteResponse = await fetch(`${baseUrl}/transfers/zones/${created.id}`, {
            method: 'DELETE',
            headers: authHeaders(Role.Administrator),
        });

        expect(deleteResponse.status).toBe(204);
        const emptyList = await (
            await fetch(`${baseUrl}/transfers/zones`, { headers: authHeaders(Role.Operator) })
        ).json();
        expect(emptyList).toEqual([]);
    });

    it('returns 400 when boundary has fewer than three points', async () => {
        const response = await fetch(`${baseUrl}/transfers/zones`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(
                validZoneBody({
                    boundaryVertices: [
                        { longitude: -56.18, latitude: -34.9 },
                        { longitude: -56.19, latitude: -34.9 },
                    ],
                })
            ),
        });
        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.details).toContain('boundaryVertices must contain at least three points.');
    });

    it('returns 404 when a zone does not exist', async () => {
        const response = await fetch(`${baseUrl}/transfers/zones/missing-id`, {
            headers: authHeaders(Role.Operator),
        });

        expect(response.status).toBe(404);
    });

    it('returns 405 for unsupported methods on zones collection', async () => {
        const response = await fetch(`${baseUrl}/transfers/zones`, { method: 'PATCH' });

        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, POST');
    });

    it('does not treat /transfers/zones as a transfer id route', async () => {
        const response = await fetch(`${baseUrl}/transfers/zones`, {
            headers: authHeaders(Role.Operator),
        });

        expect(response.status).toBe(200);
        expect(Array.isArray(await response.json())).toBe(true);
    });
});

describe('createTransfersApp assignment (F12)', () => {
    async function seedTransfer(
        bookingId: string,
        goods: Array<{ description: string; size?: number; categoryId: string }> = [
            { description: 'monitor', size: 10, categoryId: '56' },
        ]
    ) {
        return transfersModule.registerTransferForBooking.fromBooking({
            bookingId,
            customerId: 'customer-1',
            companyId: null,
            categories: defaultCategories('56'),
            date: '2026-06-15T14:00:00.000Z',
            origin: { label: 'Centro', latitude: -34.9058944, longitude: -56.1913092 },
            destination: { label: 'Pocitos', latitude: -34.923056, longitude: -56.159444 },
            goods,
        });
    }

    it('gets a transfer by id', async () => {
        const transfer = await seedTransfer('booking-get-1');

        const response = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            headers: authHeaders(Role.Operator),
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toMatchObject({
            id: transfer.id,
            bookingId: 'booking-get-1',
            status: 'requested',
        });
    });

    it('assigns vehicle and driver via PATCH /transfers/:transferId', async () => {
        const transfer = await seedTransfer('booking-f12-1');
        const vehicleResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody({ capacity: 500 })),
        });
        const vehicle = await vehicleResponse.json();

        const assignResponse = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicle.id, driverId: 'driver-laura' }),
        });
        const assigned = await assignResponse.json();

        expect(assignResponse.status).toBe(200);
        expect(assigned).toMatchObject({
            id: transfer.id,
            bookingId: 'booking-f12-1',
            status: 'assigned',
            vehicleId: vehicle.id,
            driverId: 'driver-laura',
        });

        const vehicleAfterAssign = await fetch(`${baseUrl}/transfers/vehicles/${vehicle.id}`, {
            headers: authHeaders(Role.Operator),
        });
        expect((await vehicleAfterAssign.json()).available).toBe(false);
    });

    it('returns 409 when the vehicle is already assigned at the same time', async () => {
        const transferA = await seedTransfer('booking-a', [
            { description: 'box', size: 10, categoryId: '56' },
        ]);
        const transferB = await seedTransfer('booking-b', [
            { description: 'box', size: 10, categoryId: '56' },
        ]);

        const vehicleResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody({ capacity: 500 })),
        });
        const vehicle = await vehicleResponse.json();

        const firstAssign = await fetch(`${baseUrl}/transfers/${transferA.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicle.id, driverId: 'driver-1' }),
        });
        expect(firstAssign.status).toBe(200);

        const conflict = await fetch(`${baseUrl}/transfers/${transferB.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicle.id, driverId: 'driver-2' }),
        });

        expect(conflict.status).toBe(409);
    });

    it('returns 409 when the driver is already assigned at the same time', async () => {
        const transferA = await seedTransfer('booking-driver-a', [
            { description: 'box', size: 10, categoryId: '56' },
        ]);
        const transferB = await seedTransfer('booking-driver-b', [
            { description: 'box', size: 10, categoryId: '56' },
        ]);

        const vehicleAResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(
                validVehicleBody({ capacity: 500, licensePlate: 'DRVA123', gpsDeviceId: 'gps-drv-a' })
            ),
        });
        const vehicleA = await vehicleAResponse.json();

        const vehicleBResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(
                validVehicleBody({ capacity: 500, licensePlate: 'DRVB456', gpsDeviceId: 'gps-drv-b' })
            ),
        });
        const vehicleB = await vehicleBResponse.json();

        const firstAssign = await fetch(`${baseUrl}/transfers/${transferA.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicleA.id, driverId: 'driver-shared' }),
        });
        expect(firstAssign.status).toBe(200);

        const conflict = await fetch(`${baseUrl}/transfers/${transferB.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicleB.id, driverId: 'driver-shared' }),
        });

        expect(conflict.status).toBe(409);
    });

    it('returns 400 when vehicle capacity is insufficient', async () => {
        const transfer = await seedTransfer('booking-capacity', [
            { description: 'heavy', size: 500, categoryId: '56' },
        ]);

        const vehicleResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody({ capacity: 100 })),
        });
        const vehicle = await vehicleResponse.json();

        const response = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicle.id, driverId: 'driver-1' }),
        });

        expect(response.status).toBe(400);
    });

    it('returns 404 when transfer does not exist', async () => {
        const response = await fetch(`${baseUrl}/transfers/missing-transfer-id`, {
            headers: authHeaders(Role.Operator),
        });

        expect(response.status).toBe(404);
    });
});

describe('createTransfersApp start transfer (F13)', () => {
    async function seedAndAssign(bookingId: string, driverId = 'driver-laura') {
        const transfer = await transfersModule.registerTransferForBooking.fromBooking({
            bookingId,
            customerId: 'customer-1',
            companyId: null,
            categories: defaultCategories('56'),
            date: '2026-06-15T14:00:00.000Z',
            origin: { label: 'Centro', latitude: -34.9058944, longitude: -56.1913092 },
            destination: { label: 'Pocitos', latitude: -34.923056, longitude: -56.159444 },
            goods: [{ description: 'monitor', size: 10, categoryId: '56' }],
        });

        const vehicleResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody({ capacity: 500 })),
        });
        const vehicle = await vehicleResponse.json();

        await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicle.id, driverId }),
        });

        return { transfer, vehicle, driverId };
    }

    it('starts an assigned transfer via PATCH with status in_progress', async () => {
        const { transfer, vehicle, driverId } = await seedAndAssign('booking-f13-1');

        const response = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ status: 'in_progress', driverId, vehicleId: vehicle.id }),
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toMatchObject({
            id: transfer.id,
            status: 'in_progress',
            driverId,
            vehicleId: vehicle.id,
        });
        expect(body.startedAt).toBeTruthy();
    });

    it('returns 409 when driver does not match assignment', async () => {
        const { transfer, vehicle } = await seedAndAssign('booking-f13-driver');

        const response = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({
                status: 'in_progress',
                driverId: 'other-driver',
                vehicleId: vehicle.id,
            }),
        });

        expect(response.status).toBe(409);
    });

    it('returns 409 when vehicle does not match assignment', async () => {
        const { transfer, driverId } = await seedAndAssign('booking-f13-vehicle');

        const response = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({
                status: 'in_progress',
                driverId,
                vehicleId: 'other-vehicle',
            }),
        });

        expect(response.status).toBe(409);
    });

    it('returns 409 when transfer is not assigned yet', async () => {
        const transfer = await transfersModule.registerTransferForBooking.fromBooking({
            bookingId: 'booking-f13-not-assigned',
            customerId: 'customer-1',
            companyId: null,
            categories: defaultCategories('56'),
            date: '2026-06-15T14:00:00.000Z',
            origin: { label: 'Centro', latitude: -34.9058944, longitude: -56.1913092 },
            destination: { label: 'Pocitos', latitude: -34.923056, longitude: -56.159444 },
            goods: [{ description: 'box', size: 10, categoryId: '56' }],
        });

        const response = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({
                status: 'in_progress',
                driverId: 'driver-laura',
                vehicleId: 'van-1',
            }),
        });

        expect(response.status).toBe(409);
    });

    it('is idempotent when already in progress for the same driver and vehicle', async () => {
        const { transfer, vehicle, driverId } = await seedAndAssign('booking-f13-idempotent');

        const first = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ status: 'in_progress', driverId, vehicleId: vehicle.id }),
        });
        const started = await first.json();

        const second = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ status: 'in_progress', driverId, vehicleId: vehicle.id }),
        });
        const again = await second.json();

        expect(second.status).toBe(200);
        expect(again.startedAt).toBe(started.startedAt);
    });
});

describe('createTransfersApp complete transfer (F17)', () => {
    async function seedAssignAndStart(bookingId: string, driverId = 'driver-laura') {
        const transfer = await transfersModule.registerTransferForBooking.fromBooking({
            bookingId,
            customerId: 'customer-1',
            companyId: null,
            categories: defaultCategories('56'),
            date: '2026-06-15T14:00:00.000Z',
            origin: { label: 'Centro', latitude: -34.9058944, longitude: -56.1913092 },
            destination: { label: 'Pocitos', latitude: -34.923056, longitude: -56.159444 },
            goods: [{ description: 'monitor', size: 10, categoryId: '56' }],
        });

        const vehicleResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(
                validVehicleBody({ capacity: 500, licensePlate: `F17${bookingId.slice(-4)}`, gpsDeviceId: `gps-${bookingId}` })
            ),
        });
        const vehicle = await vehicleResponse.json();

        await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicle.id, driverId }),
        });

        await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ status: 'in_progress', driverId, vehicleId: vehicle.id }),
        });

        return { transfer, vehicle, driverId };
    }

    it('completes assign → start → complete flow and frees the vehicle', async () => {
        const { transfer, vehicle, driverId } = await seedAssignAndStart('booking-f17-flow');

        const completeResponse = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ status: 'completed', driverId, vehicleId: vehicle.id }),
        });
        const completed = await completeResponse.json();

        expect(completeResponse.status).toBe(200);
        expect(completed).toMatchObject({
            id: transfer.id,
            status: 'completed',
            driverId,
            vehicleId: vehicle.id,
        });
        expect(completed.completedAt).toBeTruthy();

        const vehicleResponse = await fetch(`${baseUrl}/transfers/vehicles/${vehicle.id}`, {
            headers: authHeaders(Role.Operator),
        });
        expect((await vehicleResponse.json()).available).toBe(true);
    });

    it('returns 409 when transfer is not in progress yet', async () => {
        const transfer = await transfersModule.registerTransferForBooking.fromBooking({
            bookingId: 'booking-f17-not-started',
            customerId: 'customer-1',
            companyId: null,
            categories: defaultCategories('56'),
            date: '2026-06-15T14:00:00.000Z',
            origin: { label: 'Centro', latitude: -34.9058944, longitude: -56.1913092 },
            destination: { label: 'Pocitos', latitude: -34.923056, longitude: -56.159444 },
            goods: [{ description: 'box', size: 10, categoryId: '56' }],
        });

        const vehicleResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(validVehicleBody({ capacity: 500, licensePlate: 'F17NS99', gpsDeviceId: 'gps-f17-ns' })),
        });
        const vehicle = await vehicleResponse.json();

        await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicle.id, driverId: 'driver-laura' }),
        });

        const response = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({
                status: 'completed',
                driverId: 'driver-laura',
                vehicleId: vehicle.id,
            }),
        });

        expect(response.status).toBe(409);
    });

    it('is idempotent when already completed for the same driver and vehicle', async () => {
        const { transfer, vehicle, driverId } = await seedAssignAndStart('booking-f17-idempotent');

        const first = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ status: 'completed', driverId, vehicleId: vehicle.id }),
        });
        const completed = await first.json();

        const second = await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ status: 'completed', driverId, vehicleId: vehicle.id }),
        });
        const again = await second.json();

        expect(second.status).toBe(200);
        expect(again.completedAt).toBe(completed.completedAt);
    });
});

describe('createTransfersApp active transfers (F18)', () => {
    async function seedAssignAndStart(
        bookingId: string,
        overrides: {
            driverId?: string;
            licensePlate?: string;
            goods?: Array<{ description: string; size?: number; categoryId: string }>;
        } = {}
    ) {
        const driverId = overrides.driverId ?? 'driver-laura';
        const transfer = await transfersModule.registerTransferForBooking.fromBooking({
            bookingId,
            customerId: 'customer-1',
            companyId: null,
            categories: defaultCategories('56'),
            date: '2026-06-15T14:00:00.000Z',
            origin: { label: 'Centro', latitude: -34.9058944, longitude: -56.1913092 },
            destination: { label: 'Aeropuerto', latitude: -34.838, longitude: -56.0308 },
            goods: overrides.goods ?? [{ description: 'monitor', size: 10, categoryId: '56' }],
        });

        const vehicleResponse = await fetch(`${baseUrl}/transfers/vehicles`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify(
                validVehicleBody({
                    capacity: 500,
                    licensePlate: overrides.licensePlate ?? `F18${bookingId.slice(-4)}`,
                    gpsDeviceId: `gps-${bookingId}`,
                })
            ),
        });
        const vehicle = await vehicleResponse.json();

        await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ vehicleId: vehicle.id, driverId }),
        });

        await fetch(`${baseUrl}/transfers/${transfer.id}`, {
            method: 'PATCH',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ status: 'in_progress', driverId, vehicleId: vehicle.id }),
        });

        return { transfer, vehicle, driverId };
    }

    it('lists active transfers with enriched vehicle and driver', async () => {
        const { transfer, vehicle, driverId } = await seedAssignAndStart('booking-f18-list', {
            licensePlate: 'van1234',
        });
        await transfersModule.registerTransferForBooking.fromBooking({
            bookingId: 'booking-f18-completed',
            customerId: 'customer-1',
            companyId: null,
            categories: defaultCategories('56'),
            date: '2026-06-16T14:00:00.000Z',
            origin: { label: 'Pocitos', latitude: -34.923056, longitude: -56.159444 },
            destination: { label: 'Centro', latitude: -34.9058944, longitude: -56.1913092 },
            goods: [{ description: 'box', size: 10, categoryId: '56' }],
        });

        const response = await fetch(`${baseUrl}/transfers?active=true`, {
            headers: authHeaders(Role.Operator),
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.totalItems).toBeGreaterThanOrEqual(1);
        expect(body.items).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: transfer.id,
                    origin: {
                        label: 'Centro',
                        latitude: -34.9058944,
                        longitude: -56.1913092,
                    },
                    destination: {
                        label: 'Aeropuerto',
                        latitude: -34.838,
                        longitude: -56.0308,
                    },
                    status: 'in_progress',
                    vehicle: {
                        id: vehicle.id,
                        licensePlate: 'VAN1234',
                        type: 'van',
                    },
                    driver: { id: driverId },
                    hasActiveAlerts: false,
                    activeAlerts: [],
                }),
            ])
        );
    });

    it('filters active transfers by hasActiveAlerts', async () => {
        const { transfer } = await seedAssignAndStart('booking-f18-alerts');
        await seedAssignAndStart('booking-f18-no-alerts', { driverId: 'driver-clean' });

        await transfersModule.activeAlertsProjection.upsertActiveAlert({
            id: 'alert-f18',
            transferId: transfer.id,
            type: 'red_zone_entry',
            description: 'Red zone',
            triggeredAt: new Date('2026-06-01T12:10:00Z'),
        });

        const withAlerts = await (
            await fetch(`${baseUrl}/transfers?active=true&hasActiveAlerts=true`, {
                headers: authHeaders(Role.Operator),
            })
        ).json();
        expect(withAlerts.totalItems).toBe(1);
        expect(withAlerts.items[0].id).toBe(transfer.id);
        expect(withAlerts.items[0].hasActiveAlerts).toBe(true);
        expect(withAlerts.items[0].activeAlerts).toHaveLength(1);

        const withoutAlerts = await (
            await fetch(`${baseUrl}/transfers?active=true&hasActiveAlerts=false`, {
                headers: authHeaders(Role.Operator),
            })
        ).json();
        expect(withoutAlerts.items.every((item: { hasActiveAlerts: boolean }) => !item.hasActiveAlerts)).toBe(
            true
        );
    });

    it('rejects invalid hasActiveAlerts query', async () => {
        const response = await fetch(`${baseUrl}/transfers?active=true&hasActiveAlerts=maybe`, {
            headers: authHeaders(Role.Operator),
        });
        expect(response.status).toBe(400);
    });

    it('filters active transfers by vehicleId, driverId and categoryId', async () => {
        const { transfer, vehicle, driverId } = await seedAssignAndStart('booking-f18-filter', {
            licensePlate: 'flt9999',
        });
        await seedAssignAndStart('booking-f18-other', {
            driverId: 'driver-other',
            licensePlate: 'oth8888',
            goods: [{ description: 'sofa', size: 100, categoryId: '12' }],
        });

        const byVehicle = await (
            await fetch(`${baseUrl}/transfers?active=true&vehicleId=${vehicle.id}`, {
                headers: authHeaders(Role.Operator),
            })
        ).json();
        expect(byVehicle.items.map((item: { id: string }) => item.id)).toEqual([transfer.id]);

        const byDriver = await (
            await fetch(`${baseUrl}/transfers?active=true&driverId=${driverId}`, {
                headers: authHeaders(Role.Operator),
            })
        ).json();
        expect(byDriver.items.map((item: { id: string }) => item.id)).toEqual([transfer.id]);

        const byCategory = await (
            await fetch(`${baseUrl}/transfers?active=true&categoryId=56`, {
                headers: authHeaders(Role.Operator),
            })
        ).json();
        expect(byCategory.items.map((item: { id: string }) => item.id)).toContain(transfer.id);
    });

    it('keeps legacy list response without active=true', async () => {
        await seedAssignAndStart('booking-f18-legacy');

        const response = await fetch(`${baseUrl}/transfers`, {
            headers: authHeaders(Role.Operator),
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.transfers).toEqual(expect.any(Array));
        expect(body.items).toBeUndefined();
    });
});
