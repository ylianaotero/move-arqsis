import { AddressInfo } from 'net';
import { createServer, type Server } from 'http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTelemetryApp } from '../../src/http/createTelemetryServer';
import { createTelemetryModule } from '../../src/bootstrap/telemetryModule';
import { AlertStatus, AlertType } from '../../src/domain/Alert';
import { InMemoryAlertRepository } from '../../src/infrastructure/InMemoryAlertRepository';
import { InMemoryGpsPositionRepository } from '../../src/infrastructure/InMemoryGpsPositionRepository';
import {
    StubActiveTransferLookup,
    StubGpsDeviceRegistry,
    StubZoneCatalog,
    redZonePolygon,
} from '../doubles/stubs';

let server: Server;
let baseUrl: string;

beforeEach(async () => {
    const module = createTelemetryModule({
        gpsPositionRepository: new InMemoryGpsPositionRepository(),
        alertRepository: new InMemoryAlertRepository([
            {
                id: 'alert-1',
                transferId: 'transfer-1',
                type: AlertType.RedZoneEntry,
                status: AlertStatus.Active,
                description: 'Vehicle entered a red zone during transfer.',
                latitude: -34.905,
                longitude: -56.165,
                triggeredAt: new Date('2026-06-17T12:00:00.000Z'),
                resolvedAt: null,
                createdAt: new Date('2026-06-17T12:00:00.000Z'),
            },
        ]),
        gpsDeviceRegistry: new StubGpsDeviceRegistry(['gps-001']),
        activeTransferLookup: new StubActiveTransferLookup([
            {
                id: 'transfer-1',
                vehicleId: 'vehicle-1',
                categoryIds: ['cat-alerts'],
                generatesAlerts: true,
            },
        ]),
        zoneCatalog: new StubZoneCatalog([
            {
                id: 'zone-red',
                name: 'Puerto',
                type: 'red',
                polygon: redZonePolygon(-56.2, -34.91, -56.15, -34.9),
            },
        ]),
        prolongedStopMinutes: 5,
        prolongedStopRadiusMeters: 50,
    });

    server = createServer(createTelemetryApp(module));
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

describe('createTelemetryApp', () => {
    it('answers health check', async () => {
        const response = await fetch(`${baseUrl}/health`);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'ok', service: 'telemetry' });
    });

    it('ingests GPS positions (F14)', async () => {
        const response = await fetch(`${baseUrl}/telemetry/gps`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                deviceId: 'gps-001',
                latitude: -34.905,
                longitude: -56.165,
                recordedAt: '2026-06-17T12:00:00.000Z',
            }),
        });

        expect(response.status).toBe(201);
        const body = await response.json();
        expect(body).toMatchObject({
            deviceId: 'gps-001',
            transferId: 'transfer-1',
            latitude: -34.905,
            longitude: -56.165,
        });
        expect(body.id).toEqual(expect.any(String));
    });

    it('rejects unregistered GPS devices', async () => {
        const response = await fetch(`${baseUrl}/telemetry/gps`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                deviceId: 'unknown',
                latitude: -34.905,
                longitude: -56.165,
                recordedAt: '2026-06-17T12:00:00.000Z',
            }),
        });

        expect(response.status).toBe(403);
    });

    it('lists alerts with optional filters (F16)', async () => {
        const allResponse = await fetch(`${baseUrl}/telemetry/alerts`);
        expect(allResponse.status).toBe(200);
        const allBody = await allResponse.json();
        expect(allBody.alerts).toHaveLength(1);

        const filteredResponse = await fetch(
            `${baseUrl}/telemetry/alerts?transferId=transfer-1&status=active`
        );
        expect(filteredResponse.status).toBe(200);
        const filteredBody = await filteredResponse.json();
        expect(filteredBody.alerts[0]).toMatchObject({
            id: 'alert-1',
            transferId: 'transfer-1',
            type: AlertType.RedZoneEntry,
            status: AlertStatus.Active,
        });
    });
});
