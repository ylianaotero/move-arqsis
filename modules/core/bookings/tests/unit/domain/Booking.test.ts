import { describe, expect, it } from 'vitest';

import {
    BookingStatus,
    allGoodsClassified,
    inferBookingCategoryFromGoods,
    type Booking,
} from '../../../src/domain/Booking';
import type { Good } from '../../../src/domain/Good';
import { CENTRO, POCITOS } from '../../fixtures/geoLocations';

function good(categoryId: string | null, description = 'a good'): Good {
    return { description, value: undefined, size: undefined, categoryId };
}

function booking(goods: Good[]): Booking {
    return {
        id: 'booking-1',
        customerId: 'cust-1',
        companyId: null,
        origin: CENTRO,
        destination: POCITOS,
        date: new Date('2026-06-01T12:00:00Z'),
        inferredCategoryId: null,
        goods,
        status: BookingStatus.PendingClassification,
        cost: null,
        createdAt: new Date('2026-01-01T12:00:00Z'),
    };
}

describe('allGoodsClassified', () => {
    it('is true when every good has a category', () => {
        expect(allGoodsClassified(booking([good('56'), good('166')]))).toBe(true);
    });

    it('is false when at least one good is unclassified', () => {
        expect(allGoodsClassified(booking([good('56'), good(null)]))).toBe(false);
    });

    it('is true for an empty list of goods', () => {
        expect(allGoodsClassified(booking([]))).toBe(true);
    });
});

describe('inferBookingCategoryFromGoods', () => {
    it('returns the first good category when all goods are classified', () => {
        expect(inferBookingCategoryFromGoods([good('56'), good('166')])).toBe('56');
    });

    it('returns null when some good is still unclassified', () => {
        expect(inferBookingCategoryFromGoods([good('56'), good(null)])).toBeNull();
    });

    it('returns null when there are no goods', () => {
        expect(inferBookingCategoryFromGoods([])).toBeNull();
    });
});
