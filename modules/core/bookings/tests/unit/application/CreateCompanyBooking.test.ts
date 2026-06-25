import { beforeEach, describe, expect, it } from 'vitest';

import {
    CreateCompanyBooking,
    type CreateCompanyBookingInput,
} from '../../../src/application/CreateCompanyBooking';
import type {
    PreRegisteredCatalogGood,
    PreRegisteredGoodsProvider,
} from '../../../src/application/ports/PreRegisteredGoodsProvider';
import type { FrequentCustomerRanking } from '../../../src/application/ports/FrequentCustomerRanking';
import { BookingStatus } from '../../../src/domain/Booking';
import { BookingValidationError } from '../../../src/domain/errors';
import { InMemoryBookingRepository } from '../../../src/infrastructure/InMemoryBookingRepository';
import { createFakeClock } from '../../doubles/fakeClock';
import { QuoteBooking } from '../../../src/application/QuoteBooking';
import { DEPOSITO_CENTRAL, POCITOS } from '../../fixtures/geoLocations';

const NOW = new Date('2026-01-01T12:00:00Z');
const FUTURE_DATE = new Date('2026-06-01T12:00:00Z');
const PAST_DATE = new Date('2025-06-01T12:00:00Z');

let repository: InMemoryBookingRepository;
let sequence: number;
let goods: Map<string, PreRegisteredCatalogGood>;

function fakeProvider(): PreRegisteredGoodsProvider {
    return {
        async findById(userId, goodId) {
            const good = goods.get(goodId);
            if (!good || good.userId !== userId) {
                return null;
            }
            return good;
        },
    };
}

function build(ranking?: FrequentCustomerRanking): CreateCompanyBooking {
    return new CreateCompanyBooking({
        clock: createFakeClock(NOW),
        idGenerator: { next: () => `booking-${++sequence}` },
        preRegisteredGoods: fakeProvider(),
        repository,
        eventPublisher: { publish: async () => {} },
        frequentCustomerRanking: ranking,
        categorySnapshotProvider: {
            snapshotsForCategoryIds: async (categoryIds) =>
                categoryIds.map((categoryId) => ({
                    categoryId,
                    requiresRefrigeration: false,
                    allowedVehicleTypes: [],
                    generatesAlerts: false,
                })),
        },
        quoteBooking: new QuoteBooking({
            repository,
            surchargeResolver: { maxSurchargePercentForCategoryIds: async () => 0 },
        }),
    });
}

function input(overrides: Partial<CreateCompanyBookingInput> = {}): CreateCompanyBookingInput {
    return {
        customerId: 'company-user-1',
        goods: ['good-1'],
        date: FUTURE_DATE,
        origin: DEPOSITO_CENTRAL,
        destination: POCITOS,
        ...overrides,
    };
}

beforeEach(() => {
    repository = new InMemoryBookingRepository();
    sequence = 0;
    goods = new Map<string, PreRegisteredCatalogGood>([
        [
            'good-1',
            { id: 'good-1', userId: 'company-user-1', description: 'Monitor HP', categoryId: '56', value: 500, size: 2 },
        ],
        [
            'good-2',
            { id: 'good-2', userId: 'company-user-1', description: 'Silla', categoryId: '166', value: null, size: null },
        ],
        [
            'other',
            { id: 'other', userId: 'company-user-2', description: 'Mesa', categoryId: '166', value: null, size: null },
        ],
    ]);
});

describe('CreateCompanyBooking', () => {
    it('builds a ready-for-payment booking from pre-registered goods', async () => {
        const booking = await build().execute(input({ goods: ['good-1', 'good-2'] }));

        expect(booking.customerId).toBe('company-user-1');
        expect(booking.status).toBe(BookingStatus.ReadyForPayment);
        expect(booking.inferredCategoryId).toBe('56');
        expect(booking.cost).toBeGreaterThan(0);
        expect(booking.createdAt).toBeInstanceOf(Date);
        expect(booking.updatedAt).toEqual(booking.createdAt);
        expect(booking.goods).toEqual([
            { description: 'Monitor HP', value: 500, size: 2, categoryId: '56' },
            { description: 'Silla', value: undefined, size: undefined, categoryId: '166' },
        ]);
        await expect(repository.findById(booking.id)).resolves.toMatchObject({
            customerId: 'company-user-1',
            status: BookingStatus.ReadyForPayment,
        });
    });

    it('rejects a pre-registered good that does not exist for the user', async () => {
        await expect(build().execute(input({ goods: ['missing'] }))).rejects.toBeInstanceOf(
            BookingValidationError
        );
    });

    it('rejects a pre-registered good that belongs to another user', async () => {
        await expect(build().execute(input({ goods: ['other'] }))).rejects.toBeInstanceOf(
            BookingValidationError
        );
    });

    it('rejects a non-future date', async () => {
        await expect(build().execute(input({ date: PAST_DATE }))).rejects.toBeInstanceOf(
            BookingValidationError
        );
    });

    it('rejects when there are no goods', async () => {
        await expect(build().execute(input({ goods: [] }))).rejects.toBeInstanceOf(
            BookingValidationError
        );
    });

    it('rejects a booking when origin and destination are the same location', async () => {
        await expect(
            build().execute(input({ origin: DEPOSITO_CENTRAL, destination: DEPOSITO_CENTRAL }))
        ).rejects.toMatchObject({
            errors: expect.arrayContaining(['Origin and destination must be different locations.']),
        });
    });

    it('records the company booking in the frequent customer ranking (R1)', async () => {
        const recorded: Array<{ customerId: string; createdAt: Date }> = [];
        const ranking: FrequentCustomerRanking = {
            isTopFrequent: async () => false,
            getTopFrequentCustomerIds: async () => [],
            recordCompanyBooking: async (customerId, createdAt) => {
                recorded.push({ customerId, createdAt });
            },
            refresh: async () => {},
        };

        const booking = await build(ranking).execute(input());

        expect(recorded).toEqual([
            { customerId: 'company-user-1', createdAt: booking.createdAt },
        ]);
    });
});
