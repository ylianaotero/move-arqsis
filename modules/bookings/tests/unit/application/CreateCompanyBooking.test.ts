import { beforeEach, describe, expect, it } from 'vitest';

import {
    CreateCompanyBooking,
    type CompanyBookingGoodInput,
    type CreateCompanyBookingInput,
} from '../../../src/application/CreateCompanyBooking';
import type {
    PreRegisteredCompanyGood,
    PreRegisteredGoodsProvider,
} from '../../../src/application/ports/PreRegisteredGoodsProvider';
import { BookingStatus } from '../../../src/domain/Booking';
import { BookingValidationError } from '../../../src/domain/errors';
import { InMemoryBookingRepository } from '../../../src/infrastructure/InMemoryBookingRepository';
import { createFakeClock } from '../../doubles/fakeClock';

const NOW = new Date('2026-01-01T12:00:00Z');
const FUTURE_DATE = new Date('2026-06-01T12:00:00Z');
const PAST_DATE = new Date('2025-06-01T12:00:00Z');
const VALID_CATEGORIES = ['56', '166'];

let repository: InMemoryBookingRepository;
let sequence: number;
let goods: Map<string, PreRegisteredCompanyGood>;

function fakeProvider(): PreRegisteredGoodsProvider {
    return {
        async findById(companyId, goodId) {
            const good = goods.get(goodId);
            if (!good || good.companyId !== companyId) {
                return null;
            }
            return good;
        },
    };
}

function build(): CreateCompanyBooking {
    return new CreateCompanyBooking({
        clock: createFakeClock(NOW),
        idGenerator: { next: () => `booking-${++sequence}` },
        preRegisteredGoods: fakeProvider(),
        repository,
        isValidCategoryId: (categoryId) => VALID_CATEGORIES.includes(categoryId),
    });
}

function input(overrides: Partial<CreateCompanyBookingInput> = {}): CreateCompanyBookingInput {
    return {
        customerId: 'user-1',
        companyId: 'company-1',
        goods: [{ goodId: 'good-1' }],
        date: FUTURE_DATE,
        origin: 'Depósito central',
        destination: 'Pocitos',
        ...overrides,
    };
}

beforeEach(() => {
    repository = new InMemoryBookingRepository();
    sequence = 0;
    goods = new Map<string, PreRegisteredCompanyGood>([
        [
            'good-1',
            { id: 'good-1', companyId: 'company-1', description: 'Monitor HP', categoryId: '56', value: 500, size: 2 },
        ],
        [
            'good-2',
            { id: 'good-2', companyId: 'company-1', description: 'Silla', categoryId: '166', value: null, size: null },
        ],
        [
            'other',
            { id: 'other', companyId: 'company-2', description: 'Mesa', categoryId: '166', value: null, size: null },
        ],
    ]);
});

describe('CreateCompanyBooking', () => {
    it('builds a ready-for-payment booking from pre-registered goods without classifying', async () => {
        const booking = await build().execute(input({ goods: [{ goodId: 'good-1' }, { goodId: 'good-2' }] }));

        expect(booking.companyId).toBe('company-1');
        expect(booking.status).toBe(BookingStatus.ReadyForPayment);
        expect(booking.inferredCategoryId).toBe('56');
        expect(booking.goods).toEqual([
            { description: 'Monitor HP', value: 500, size: 2, categoryId: '56' },
            { description: 'Silla', value: undefined, size: undefined, categoryId: '166' },
        ]);
        await expect(repository.findById(booking.id)).resolves.toMatchObject({
            companyId: 'company-1',
            status: BookingStatus.ReadyForPayment,
        });
    });

    it('accepts ad-hoc (not pre-registered) goods with a company-selected category', async () => {
        const booking = await build().execute(
            input({ goods: [{ description: 'Cajas de repuestos', categoryId: '166', value: 120, size: 4 }] })
        );

        expect(booking.status).toBe(BookingStatus.ReadyForPayment);
        expect(booking.goods).toEqual([
            { description: 'Cajas de repuestos', value: 120, size: 4, categoryId: '166' },
        ]);
    });

    it('supports mixing pre-registered and ad-hoc goods', async () => {
        const booking = await build().execute(
            input({ goods: [{ goodId: 'good-1' }, { description: 'Cajas', categoryId: '166' }] })
        );

        expect(booking.goods.map((good) => good.categoryId)).toEqual(['56', '166']);
    });

    it('rejects an ad-hoc good without a category', async () => {
        await expect(
            build().execute(input({ goods: [{ description: 'Cajas' }] as unknown as CompanyBookingGoodInput[] }))
        ).rejects.toBeInstanceOf(BookingValidationError);
    });

    it('rejects mixing goodId with ad-hoc fields', async () => {
        await expect(
            build().execute(
                input({
                    goods: [
                        { goodId: 'good-1', categoryId: '56' },
                    ] as unknown as CompanyBookingGoodInput[],
                })
            )
        ).rejects.toBeInstanceOf(BookingValidationError);
    });

    it('rejects an ad-hoc good with a category outside the MOVE catalog', async () => {
        await expect(
            build().execute(input({ goods: [{ description: 'Cajas', categoryId: '999' }] }))
        ).rejects.toBeInstanceOf(BookingValidationError);
    });

    it('rejects a pre-registered good that does not exist for the company', async () => {
        await expect(build().execute(input({ goods: [{ goodId: 'missing' }] }))).rejects.toBeInstanceOf(
            BookingValidationError
        );
    });

    it('rejects a pre-registered good that belongs to another company', async () => {
        await expect(build().execute(input({ goods: [{ goodId: 'other' }] }))).rejects.toBeInstanceOf(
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
});
