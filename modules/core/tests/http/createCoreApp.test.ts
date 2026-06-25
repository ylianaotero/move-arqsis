import { AddressInfo } from 'net';
import { createServer, type Server } from 'http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MoveCategory } from '@move/shared/domain';
import { Role } from '@move/shared/domain';

import { InMemoryAssignedResourcesStore, InMemoryBookingRepository } from '@move/bookings';
import { authHeaders, jsonAuthHeaders } from '../../../../packages/shared/tests/helpers/httpAuth';
import { createCoreApp } from '../../src/http/createCoreApp';
import { createBookingsModule } from '../../src/bootstrap/bookingsModule';
import { createCatalogModule } from '../../src/bootstrap/catalogModule';
import { createPreRegisteredGoodsProvider } from '../../src/bootstrap/preRegisteredGoodsProvider';
import { CENTRO, DEPOSITO_CENTRAL, POCITOS, CORDON, AEROPUERTO } from '../fixtures/geoLocations';
import { createBookingRuleUsageChecker } from '../../src/bootstrap/bookingRuleUsageChecker';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

let server: Server;
let baseUrl: string;
let assignedResourcesStore: InMemoryAssignedResourcesStore;

function futureIsoDate(): string {
    return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
}

beforeEach(async () => {
    const bookingRepository = new InMemoryBookingRepository();
    const catalogModule = createCatalogModule({
        categories: CATEGORIES,
        ruleUsageChecker: createBookingRuleUsageChecker(bookingRepository),
    });
    const bookingsModule = await createBookingsModule({
        categories: CATEGORIES,
        individualStrategyId: 'keyword',
        repository: bookingRepository,
        preRegisteredGoods: createPreRegisteredGoodsProvider(catalogModule.catalogReader),
    });
    assignedResourcesStore = new InMemoryAssignedResourcesStore();
    server = createServer(
        createCoreApp({
            bookings: bookingsModule,
            catalog: catalogModule,
            assignedResourcesStore,
        }).app
    );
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

describe('createCoreApp', () => {
    it('creates an individual booking through POST /bookings', async () => {
        const response = await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Individual),
            body: JSON.stringify({
                customerId: 'cust-1',
                origin: CENTRO,
                destination: POCITOS,
                date: futureIsoDate(),
                goods: [{ description: 'dos monitores' }],
            }),
        });

        const body = await response.json();

        expect(response.status).toBe(201);
        expect(body).toMatchObject({
            customerId: 'cust-1',
            origin: CENTRO,
            destination: POCITOS,
            inferredCategoryId: '56',
            inferredCategoryName: 'Monitores de Computadora',
            status: 'READY_FOR_PAYMENT',
            cost: expect.any(Number),
        });
        expect(body.goods).toEqual([
            { description: 'dos monitores', categoryId: '56', categoryName: 'Monitores de Computadora' },
        ]);
        expect(body.id).toEqual(expect.any(String));
        expect(body.createdAt).toEqual(expect.any(String));
    });

    it('returns 400 for validation errors', async () => {
        const response = await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Individual),
            body: JSON.stringify({
                customerId: 'cust-1',
                origin: CENTRO,
                destination: POCITOS,
                date: '2020-01-01T00:00:00.000Z',
                goods: [],
            }),
        });

        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toContain('Invalid booking');
        expect(body.details.length).toBeGreaterThanOrEqual(2);
    });

    it('creates a company booking from pre-registered goods, preloading value/size (F4.2)', async () => {
        const good = await (
            await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Company),
                body: JSON.stringify({
                    description: 'Monitor HP',
                    categoryId: '56',
                    value: 500,
                    size: 2,
                    origin: 'Depósito central',
                    destination: 'Pocitos',
                }),
            })
        ).json();

        expect(good).toMatchObject({ value: 500, size: 2 });

        const response = await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({
                customerId: 'company-user-1',
                origin: DEPOSITO_CENTRAL,
                destination: POCITOS,
                date: futureIsoDate(),
                goods: [good.id],
            }),
        });

        const body = await response.json();

        expect(response.status).toBe(201);
        expect(body).toMatchObject({
            customerId: 'company-user-1',
            inferredCategoryId: '56',
            inferredCategoryName: 'Monitores de Computadora',
            status: 'READY_FOR_PAYMENT',
        });
        expect(body.goods).toEqual([
            {
                description: 'Monitor HP',
                value: 500,
                size: 2,
                categoryId: '56',
                categoryName: 'Monitores de Computadora',
            },
        ]);
    });

    it('rejects a company booking with a typed good instead of a good id (F4.2)', async () => {
        const response = await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({
                customerId: 'company-user-1',
                origin: DEPOSITO_CENTRAL,
                destination: POCITOS,
                date: futureIsoDate(),
                goods: [{ description: 'Muebles de oficina' }],
            }),
        });

        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.details).toContain(
            'goods[0] must be a preregistered good id (string), not an object.'
        );
    });

    it('rejects a good id sent as object instead of string (F4.2)', async () => {
        const good = await (
            await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Company),
                body: JSON.stringify({ description: 'Monitor HP', categoryId: '56' }),
            })
        ).json();

        const response = await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({
                customerId: 'company-user-1',
                origin: DEPOSITO_CENTRAL,
                destination: POCITOS,
                date: futureIsoDate(),
                goods: [{ goodId: good.id, description: 'Muebles' }],
            }),
        });
        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.details).toContain(
            'goods[0] must be a preregistered good id (string), not an object.'
        );
    });

    it('rejects a company booking referencing a good from another company (F4.2)', async () => {
        const good = await (
            await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Company),
                body: JSON.stringify({ description: 'Monitor HP', categoryId: '56' }),
            })
        ).json();

        const response = await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({
                customerId: 'company-user-2',
                origin: DEPOSITO_CENTRAL,
                destination: POCITOS,
                date: futureIsoDate(),
                goods: [good.id],
            }),
        });

        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toContain('Invalid booking');
    });

    it('returns 400 for malformed JSON', async () => {
        const response = await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Individual),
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

    it('returns 405 for unsupported methods on /bookings', async () => {
        const response = await fetch(`${baseUrl}/bookings`, { method: 'DELETE' });

        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, POST');
    });

    it('lists the customer bookings filtered by status and date ranges (F7)', async () => {
        const create = async (customerId: string, description: string) =>
            (
                await fetch(`${baseUrl}/bookings`, {
                    method: 'POST',
                    headers: jsonAuthHeaders(Role.Individual),
                    body: JSON.stringify({
                        customerId,
                        origin: CENTRO,
                destination: POCITOS,
                        date: futureIsoDate(),
                        goods: [{ description }],
                    }),
                })
            ).json();

        const mine = await create('cust-7', 'dos monitores');
        await create('cust-other', 'dos monitores');

        const response = await fetch(
            `${baseUrl}/bookings?customerId=cust-7&status=READY_FOR_PAYMENT`,
            { headers: authHeaders(Role.Operator) }
        );
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.items).toHaveLength(1);
        expect(body.page).toBe(1);
        expect(body.totalItems).toBe(1);
        expect(body.items[0]).toMatchObject({
            id: mine.id,
            customerId: 'cust-7',
            status: 'READY_FOR_PAYMENT',
            goodsCount: 1,
            cost: expect.any(Number),
        });
        expect(body.items[0]).not.toHaveProperty('goods');
    });

    it('lists all bookings without customerId (paginated)', async () => {
        await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Individual),
            body: JSON.stringify({
                customerId: 'cust-op-global-1',
                origin: CENTRO,
                destination: POCITOS,
                date: futureIsoDate(),
                goods: [{ description: 'un monitor' }],
            }),
        });
        await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Individual),
            body: JSON.stringify({
                customerId: 'cust-op-global-2',
                origin: CENTRO,
                destination: AEROPUERTO,
                date: futureIsoDate(),
                goods: [{ description: 'otro monitor' }],
            }),
        });

        const response = await fetch(`${baseUrl}/bookings?pageSize=50`, {
            headers: authHeaders(Role.Operator),
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.items).toHaveLength(2);
        expect(body).toMatchObject({
            page: 1,
            pageSize: 50,
            totalItems: 2,
            totalPages: 1,
        });
    });

    it('lists bookings pending manual classification without customerId (F19)', async () => {
        const created = await (
            await fetch(`${baseUrl}/bookings`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Individual),
                body: JSON.stringify({
                    customerId: 'cust-op',
                    origin: CENTRO,
                destination: POCITOS,
                    date: futureIsoDate(),
                    goods: [{ description: 'xyzzy qwerty plumbus' }],
                }),
            })
        ).json();

        expect(created.status).toBe('REQUIRES_MANUAL_CLASSIFICATION');

        const listResponse = await fetch(
            `${baseUrl}/bookings?status=REQUIRES_MANUAL_CLASSIFICATION`,
            { headers: authHeaders(Role.Operator) }
        );
        const pending = await listResponse.json();

        expect(listResponse.status).toBe(200);
        expect(pending.items).toHaveLength(1);
        expect(pending.items[0]).toMatchObject({
            id: created.id,
            status: 'REQUIRES_MANUAL_CLASSIFICATION',
            cost: null,
        });
    });

    it('classifies and rejects operator pending bookings through POST /bookings/:id (F19)', async () => {
        const created = await (
            await fetch(`${baseUrl}/bookings`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Individual),
                body: JSON.stringify({
                    customerId: 'cust-op-2',
                    origin: CENTRO,
                destination: POCITOS,
                    date: futureIsoDate(),
                    goods: [{ description: 'xyzzy qwerty plumbus' }],
                }),
            })
        ).json();

        const classifyDenied = await fetch(`${baseUrl}/bookings/${created.id}/classify`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Individual),
            body: JSON.stringify({ assignments: [{ goodIndex: 0, categoryId: '56' }] }),
        });
        expect(classifyDenied.status).toBe(403);

        const classifyResponse = await fetch(`${baseUrl}/bookings/${created.id}/classify`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Operator),
            body: JSON.stringify({ assignments: [{ goodIndex: 0, categoryId: '56' }] }),
        });
        const classified = await classifyResponse.json();

        expect(classifyResponse.status).toBe(200);
        expect(classified).toMatchObject({
            status: 'READY_FOR_PAYMENT',
            cost: expect.any(Number),
        });

        const queueAfterClassify = await (
            await fetch(`${baseUrl}/bookings?status=REQUIRES_MANUAL_CLASSIFICATION`, {
                headers: authHeaders(Role.Operator),
            })
        ).json();
        expect(queueAfterClassify.items.some((booking: { id: string }) => booking.id === created.id)).toBe(
            false
        );

        const rejectCandidate = await (
            await fetch(`${baseUrl}/bookings`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Individual),
                body: JSON.stringify({
                    customerId: 'cust-op-3',
                    origin: CENTRO,
                destination: POCITOS,
                    date: futureIsoDate(),
                    goods: [{ description: 'otro bien irreconocible' }],
                }),
            })
        ).json();

        const rejectDenied = await fetch(`${baseUrl}/bookings/${rejectCandidate.id}/reject`, {
            method: 'POST',
            headers: authHeaders(Role.Individual),
        });
        expect(rejectDenied.status).toBe(403);

        const rejectResponse = await fetch(`${baseUrl}/bookings/${rejectCandidate.id}/reject`, {
            method: 'POST',
            headers: authHeaders(Role.Operator),
        });
        const rejected = await rejectResponse.json();

        expect(rejectResponse.status).toBe(200);
        expect(rejected.status).toBe('REJECTED');
    });

    it('returns the full detail of a booking by id (F7)', async () => {
        const created = await (
            await fetch(`${baseUrl}/bookings`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Individual),
                body: JSON.stringify({
                    customerId: 'cust-7',
                    origin: CENTRO,
                destination: POCITOS,
                    date: futureIsoDate(),
                    goods: [{ description: 'dos monitores' }],
                }),
            })
        ).json();

        const response = await fetch(`${baseUrl}/bookings/${created.id}`, {
            headers: authHeaders(Role.Individual),
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toMatchObject({
            id: created.id,
            inferredCategoryId: '56',
            cost: expect.any(Number),
            assignedResources: null,
            flight: null,
        });
        expect(body.goods).toEqual([
            expect.objectContaining({
                description: 'dos monitores',
                categoryId: '56',
                categoryName: 'Monitores de Computadora',
            }),
        ]);
        expect(body).not.toHaveProperty('goodsCount');
    });

    it('returns assignedResources with transferId when projected (F7)', async () => {
        const created = await (
            await fetch(`${baseUrl}/bookings`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Individual),
                body: JSON.stringify({
                    customerId: 'cust-assign',
                    origin: CENTRO,
                destination: POCITOS,
                    date: futureIsoDate(),
                    goods: [{ description: 'dos monitores' }],
                }),
            })
        ).json();

        await assignedResourcesStore.set(created.id, {
            transferId: 'transfer-1',
            vehicleId: 'van-1',
            driverId: 'driver-laura',
            assignedAt: new Date('2026-06-16T10:00:00.000Z'),
        });

        const response = await fetch(`${baseUrl}/bookings/${created.id}`, {
            headers: authHeaders(Role.Individual),
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.assignedResources).toEqual({
            transferId: 'transfer-1',
            vehicleId: 'van-1',
            driverId: 'driver-laura',
            assignedAt: '2026-06-16T10:00:00.000Z',
        });
    });

    it('returns 404 for a non-existent booking id (F7)', async () => {
        const response = await fetch(`${baseUrl}/bookings/does-not-exist`, {
            headers: authHeaders(Role.Individual),
        });

        expect(response.status).toBe(404);
    });

    it('pre-registers company goods with category and optional origin/destination (F3)', async () => {
        const goodResponse = await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({
                description: 'Monitor HP 24 pulgadas',
                categoryId: '56',
                origin: 'Depósito central',
                destination: 'Pocitos',
            }),
        });
        const good = await goodResponse.json();

        expect(goodResponse.status).toBe(201);
        expect(good).toMatchObject({
            userId: 'company-user-1',
            description: 'Monitor HP 24 pulgadas',
            categoryId: '56',
            categoryName: 'Monitores de Computadora',
            origin: 'Depósito central',
            destination: 'Pocitos',
        });

        const listResponse = await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
            headers: authHeaders(Role.Company),
        });
        const list = await listResponse.json();

        expect(listResponse.status).toBe(200);
        expect(list).toHaveLength(1);
    });

    it('returns a single pre-registered good (F3)', async () => {
        const created = await (
            await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Company),
                body: JSON.stringify({ description: 'Monitor HP', categoryId: '56' }),
            })
        ).json();

        const getResponse = await fetch(`${baseUrl}/catalog/users/company-user-1/goods/${created.id}`, {
            headers: authHeaders(Role.Company),
        });
        const good = await getResponse.json();

        expect(getResponse.status).toBe(200);
        expect(good).toMatchObject({ id: created.id, description: 'Monitor HP' });
    });

    it('returns 404 when a pre-registered good does not exist', async () => {
        const response = await fetch(`${baseUrl}/catalog/users/company-user-1/goods/missing-id`, {
            headers: authHeaders(Role.Company),
        });

        expect(response.status).toBe(404);
    });

    it('leaves origin/destination as null when omitted (F3)', async () => {
        const goodResponse = await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({ description: 'Quiero trasladar un monitor y una silla', categoryId: '56' }),
        });
        const good = await goodResponse.json();

        expect(goodResponse.status).toBe(201);
        expect(good.origin).toBeNull();
        expect(good.destination).toBeNull();
    });

    it('updates and deletes pre-registered goods (F3)', async () => {
        const goodResponse = await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({ description: 'Monitor HP', categoryId: '56' }),
        });
        const good = await goodResponse.json();

        const updateResponse = await fetch(`${baseUrl}/catalog/users/company-user-1/goods/${good.id}`, {
            method: 'PUT',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({ description: 'Silla de oficina', categoryId: '166', origin: 'Centro' }),
        });
        const updated = await updateResponse.json();

        expect(updateResponse.status).toBe(200);
        expect(updated).toMatchObject({
            description: 'Silla de oficina',
            categoryId: '166',
            categoryName: 'Muebles',
            origin: 'Centro',
            destination: null,
        });

        const deleteResponse = await fetch(`${baseUrl}/catalog/users/company-user-1/goods/${good.id}`, {
            method: 'DELETE',
            headers: authHeaders(Role.Company),
        });

        expect(deleteResponse.status).toBe(204);
        const list = await (
            await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
                headers: authHeaders(Role.Company),
            })
        ).json();
        expect(list).toEqual([]);
    });

    it('returns 400 when a pre-registered good uses an unknown category', async () => {
        const response = await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({ description: 'Bien frecuente', categoryId: '999' }),
        });
        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.error).toContain('Invalid catalog data');
        expect(body.details).toContain('categoryId does not exist in the MOVE catalog.');
    });

    it('returns 405 for unsupported methods on company goods collection', async () => {
        const response = await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, { method: 'PATCH' });

        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, POST');
    });

    it('lists the MOVE categories through GET /catalog/categories', async () => {
        const response = await fetch(`${baseUrl}/catalog/categories`, {
            headers: authHeaders(Role.Individual),
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toHaveLength(2);
        expect(body[0]).toEqual({
            id: '56',
            nameEs: 'Monitores de Computadora',
            nameEn: 'Computer Monitors',
            description: 'monitores LED',
            source: 'csv',
        });
        expect(body[0]).not.toHaveProperty('rule');
    });

    it('creates, gets, updates and deletes admin categories (F8)', async () => {
        const createResponse = await fetch(`${baseUrl}/catalog/categories`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify({
                nameEs: 'Instrumentos musicales',
                nameEn: 'Musical instruments',
                description: 'guitarras y pianos',
            }),
        });
        const created = await createResponse.json();

        expect(createResponse.status).toBe(201);
        expect(created).toMatchObject({
            nameEs: 'Instrumentos musicales',
            nameEn: 'Musical instruments',
            description: 'guitarras y pianos',
            source: 'admin',
        });
        expect(created).not.toHaveProperty('rule');

        const getResponse = await fetch(`${baseUrl}/catalog/categories/${created.id}`, {
            headers: authHeaders(Role.Individual),
        });
        const found = await getResponse.json();

        expect(getResponse.status).toBe(200);
        expect(found).toMatchObject({ id: created.id, nameEs: 'Instrumentos musicales' });
        expect(found).not.toHaveProperty('rule');

        const updateResponse = await fetch(`${baseUrl}/catalog/categories/${created.id}`, {
            method: 'PUT',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify({
                nameEs: 'Instrumentos delicados',
                nameEn: 'Fragile instruments',
                description: '',
            }),
        });
        const updated = await updateResponse.json();

        expect(updateResponse.status).toBe(200);
        expect(updated).toMatchObject({
            id: created.id,
            nameEs: 'Instrumentos delicados',
            nameEn: 'Fragile instruments',
            description: null,
            source: 'admin',
        });
        expect(updated).not.toHaveProperty('rule');

        const deleteResponse = await fetch(`${baseUrl}/catalog/categories/${created.id}`, {
            method: 'DELETE',
            headers: authHeaders(Role.Administrator),
        });

        expect(deleteResponse.status).toBe(204);
    });

    it('refuses to modify CSV categories (F8)', async () => {
        const response = await fetch(`${baseUrl}/catalog/categories/56`, {
            method: 'PUT',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify({
                nameEs: 'Otro nombre',
                nameEn: 'Other name',
            }),
        });
        const body = await response.json();

        expect(response.status).toBe(400);
        expect(body.details).toContain('CSV categories are read-only and cannot be modified.');
    });

    it('manages category rules (F8)', async () => {
        const upsertResponse = await fetch(`${baseUrl}/catalog/categories/56/rules`, {
            method: 'PUT',
            headers: jsonAuthHeaders(Role.Administrator),
            body: JSON.stringify({
                requiresMonitoring: true,
                generatesAlerts: false,
                costSurchargePercent: 15,
                requiresRefrigeration: false,
                allowedVehicleTypes: ['van'],
            }),
        });
        const upserted = await upsertResponse.json();

        expect(upsertResponse.status).toBe(200);
        expect(upserted).toMatchObject({
            categoryId: '56',
            requiresMonitoring: true,
            generatesAlerts: false,
            costSurchargePercent: 15,
            requiresRefrigeration: false,
            allowedVehicleTypes: ['van'],
        });

        const getResponse = await fetch(`${baseUrl}/catalog/categories/56/rules`, {
            headers: authHeaders(Role.Administrator),
        });
        const rule = await getResponse.json();

        expect(getResponse.status).toBe(200);
        expect(rule).toMatchObject({ categoryId: '56', requiresMonitoring: true });

        const categoriesWithRulesResponse = await fetch(`${baseUrl}/catalog/categories?includeRules=true`, {
            headers: authHeaders(Role.Individual),
        });
        const categoriesWithRules = await categoriesWithRulesResponse.json();

        expect(categoriesWithRulesResponse.status).toBe(200);
        expect(categoriesWithRules[0].rule).toMatchObject({ categoryId: '56', requiresMonitoring: true });

        const categoryWithoutRulesResponse = await fetch(`${baseUrl}/catalog/categories/56`, {
            headers: authHeaders(Role.Individual),
        });
        const categoryWithoutRules = await categoryWithoutRulesResponse.json();

        expect(categoryWithoutRulesResponse.status).toBe(200);
        expect(categoryWithoutRules).not.toHaveProperty('rule');

        const categoryResponse = await fetch(`${baseUrl}/catalog/categories/56?includeRules=true`, {
            headers: authHeaders(Role.Individual),
        });
        const category = await categoryResponse.json();

        expect(categoryResponse.status).toBe(200);
        expect(category.rule).toMatchObject({ categoryId: '56', requiresMonitoring: true });

        const deleteResponse = await fetch(`${baseUrl}/catalog/categories/56/rules`, {
            method: 'DELETE',
            headers: authHeaders(Role.Administrator),
        });

        expect(deleteResponse.status).toBe(204);
    });

    it('returns 409 when deleting an admin category already used in a booking (F8)', async () => {
        const category = await (
            await fetch(`${baseUrl}/catalog/categories`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Administrator),
                body: JSON.stringify({
                    nameEs: 'Equipos medicos',
                    nameEn: 'Medical equipment',
                }),
            })
        ).json();

        const good = await (
            await fetch(`${baseUrl}/catalog/users/company-user-1/goods`, {
                method: 'POST',
                headers: jsonAuthHeaders(Role.Company),
                body: JSON.stringify({ description: 'Ecografo', categoryId: category.id }),
            })
        ).json();

        await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: jsonAuthHeaders(Role.Company),
            body: JSON.stringify({
                customerId: 'company-user-1',
                origin: CENTRO,
                destination: POCITOS,
                date: futureIsoDate(),
                goods: [good.id],
            }),
        });

        const deleteResponse = await fetch(`${baseUrl}/catalog/categories/${category.id}`, {
            method: 'DELETE',
            headers: authHeaders(Role.Administrator),
        });
        const body = await deleteResponse.json();

        expect(deleteResponse.status).toBe(409);
        expect(body.error).toBe('Category cannot be deleted because it is used in bookings.');
    });

    it('returns 405 for unsupported methods on categories collection', async () => {
        const response = await fetch(`${baseUrl}/catalog/categories`, { method: 'PATCH' });

        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, POST');
    });
});
