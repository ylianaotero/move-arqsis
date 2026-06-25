import express, { type Request } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { BOOKING_READY_FOR_TRANSFER, TELEMETRY_ALERT_TRIGGERED } from '../../domain/events';
import { InMemoryEventBus } from '../../infrastructure/InMemoryEventBus';
import { createMetricsRegistry } from '../../infrastructure/observability/createMetricsRegistry';
import { httpMetricsMiddleware, normalizeRouteLabel } from '../../infrastructure/observability/httpMetricsMiddleware';
import { logExternalCall } from '../../infrastructure/observability/logExternalCall';
import { registerDomainEventObserver } from '../../infrastructure/observability/registerDomainEventObserver';
import { registerMetricsRoute } from '../../infrastructure/observability/registerMetricsRoute';
import type { Logger } from '../../application/Logger';

function createTestLogger(): Logger {
    return {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn(),
        child: vi.fn().mockReturnThis(),
    };
}

describe('normalizeRouteLabel', () => {
    it('uses the Express route template when available', () => {
        const req = {
            route: { path: '/:id' },
            baseUrl: '/bookings',
            path: '/bookings/42',
        } as Request;

        expect(normalizeRouteLabel(req)).toBe('/bookings/:id');
    });

    it('replaces UUID and numeric segments in raw paths', () => {
        const req = {
            path: '/bookings/550e8400-e29b-41d4-a716-446655440000/items/7',
        } as Request;

        expect(normalizeRouteLabel(req)).toBe('/bookings/:id/items/:id');
    });
});

describe('httpMetricsMiddleware', () => {
    it('increments request counters when the response finishes', async () => {
        const metrics = createMetricsRegistry('test');
        const app = express();
        app.use(httpMetricsMiddleware(metrics));
        app.get('/hello', (_req, res) => {
            res.status(200).send('ok');
        });

        const server = await new Promise<import('http').Server>((resolve, reject) => {
            const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
            listener.on('error', reject);
        });

        try {
            const address = server.address();
            const port = typeof address === 'object' && address ? address.port : 0;
            const response = await fetch(`http://127.0.0.1:${port}/hello`);
            expect(response.status).toBe(200);
        } finally {
            await new Promise<void>((resolve, reject) => {
                server.close((error) => (error ? reject(error) : resolve()));
            });
        }

        const body = await metrics.registry.metrics();
        expect(body).toContain('http_requests_total');
        expect(body).toContain('method="GET"');
        expect(body).toContain('route="/hello"');
        expect(body).toContain('status="200"');
    });
});

describe('registerMetricsRoute', () => {
    it('serves Prometheus text from GET /metrics', async () => {
        const metrics = createMetricsRegistry('test');
        const app = express();
        registerMetricsRoute(app, metrics.registry);

        const server = await new Promise<import('http').Server>((resolve, reject) => {
            const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
            listener.on('error', reject);
        });

        try {
            const address = server.address();
            const port = typeof address === 'object' && address ? address.port : 0;
            const response = await fetch(`http://127.0.0.1:${port}/metrics`);
            const body = await response.text();
            expect(response.status).toBe(200);
            expect(response.headers.get('content-type')).toContain('text/plain');
            expect(body).toContain('move_domain_events_total');
        } finally {
            await new Promise<void>((resolve, reject) => {
                server.close((error) => (error ? reject(error) : resolve()));
            });
        }
    });
});

describe('registerDomainEventObserver', () => {
    it('logs and counts domain events, including bookings by category', async () => {
        const bus = new InMemoryEventBus();
        const logger = createTestLogger();
        const metrics = createMetricsRegistry('test');
        registerDomainEventObserver(bus, logger, metrics);

        await bus.publish({
            topic: BOOKING_READY_FOR_TRANSFER,
            occurredAt: new Date('2026-01-01T00:00:00.000Z'),
            payload: {
                bookingId: 'b1',
                customerId: 'c1',
                categories: [
                    { categoryId: '10', requiresRefrigeration: false, allowedVehicleTypes: [], generatesAlerts: false },
                    { categoryId: '10', requiresRefrigeration: false, allowedVehicleTypes: [], generatesAlerts: false },
                    { categoryId: '20', requiresRefrigeration: false, allowedVehicleTypes: [], generatesAlerts: false },
                ],
                date: '2026-01-02',
                origin: { lat: 0, lng: 0 },
                destination: { lat: 1, lng: 1 },
                goods: [],
            },
        });

        await bus.publish({
            topic: TELEMETRY_ALERT_TRIGGERED,
            occurredAt: new Date(),
            payload: {
                alertId: 'a1',
                transferId: 't1',
                type: 'zone_exit',
                description: 'left zone',
                triggeredAt: '2026-01-01T00:00:00.000Z',
            },
        });

        expect(logger.info).toHaveBeenCalledTimes(2);

        const body = await metrics.registry.metrics();
        expect(body).toContain('move_domain_events_total');
        expect(body).toContain('topic="bookings.ready_for_transfer"');
        expect(body).toContain('category_id="10"');
        expect(body).toContain('category_id="20"');
        expect(body).toContain('type="zone_exit"');
    });
});

describe('createMetricsRegistry', () => {
    it('exposes R1 company booking and top-frequent customer metrics', async () => {
        const metrics = createMetricsRegistry('test');

        metrics.companyBookingsTotal.inc({ tier: 'top_frequent' });
        metrics.companyBookingDurationSeconds.observe({ tier: 'top_frequent' }, 0.45);
        metrics.topFrequentCustomersCount.set(20);

        const body = await metrics.registry.metrics();
        expect(body).toContain('move_company_bookings_total');
        expect(body).toContain('tier="top_frequent"');
        expect(body).toContain('move_company_booking_duration_seconds');
        expect(body).toContain('move_top_frequent_customers_count');
    });
});

describe('logExternalCall', () => {
    it('records success latency and logs the call', async () => {
        const logger = createTestLogger();
        const metrics = createMetricsRegistry('test');

        const result = await logExternalCall(
            logger,
            metrics,
            { target: 'stripe', operation: 'charge' },
            async () => 'ok'
        );

        expect(result).toBe('ok');
        expect(logger.info).toHaveBeenCalledOnce();
        expect(logger.error).not.toHaveBeenCalled();

        const body = await metrics.registry.metrics();
        expect(body).toContain('move_external_call_duration_seconds');
        expect(body).toContain('target="stripe"');
        expect(body).toContain('status="success"');
    });

    it('records error latency, logs the failure and rethrows', async () => {
        const logger = createTestLogger();
        const metrics = createMetricsRegistry('test');

        await expect(
            logExternalCall(
                logger,
                metrics,
                { target: 'auth0', operation: 'login' },
                async () => {
                    throw new Error('denied');
                }
            )
        ).rejects.toThrow('denied');

        expect(logger.error).toHaveBeenCalledOnce();

        const body = await metrics.registry.metrics();
        expect(body).toContain('status="error"');
    });
});
