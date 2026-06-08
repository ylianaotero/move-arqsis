import { describe, expect, it } from 'vitest';

import type { DomainEvent } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';

import { createCategoryUsageProjectionHandler } from '../../src/application/categoryUsageProjectionHandler';
import { createRuleUsageChecker } from '../../src/application/ruleUsageChecker';
import { InMemoryCategoryUsage } from '../../src/infrastructure/InMemoryCategoryUsage';

describe('category usage projection handler', () => {
    it('marks every category from BOOKING_CREATED as used', async () => {
        const categoryUsage = new InMemoryCategoryUsage();
        const handler = createCategoryUsageProjectionHandler(categoryUsage);

        await handler(event(['56', '166']));

        await expect(categoryUsage.isUsed('56')).resolves.toBe(true);
        await expect(categoryUsage.isUsed('166')).resolves.toBe(true);
        await expect(categoryUsage.isUsed('999')).resolves.toBe(false);
    });

    it('supports the RuleUsageChecker used by F8 guards', async () => {
        const categoryUsage = new InMemoryCategoryUsage();
        const checker = createRuleUsageChecker(categoryUsage);

        await categoryUsage.markUsed('56');

        await expect(checker.isCategoryUsedInBookings('56')).resolves.toBe(true);
        await expect(checker.isCategoryUsedInBookings('166')).resolves.toBe(false);
    });
});

function event(categoryIds: string[]): DomainEvent<BookingCreatedPayload> {
    return {
        topic: BOOKING_CREATED,
        payload: {
            bookingId: 'booking-1',
            customerId: 'customer-1',
            companyId: null,
            categoryIds,
        },
        occurredAt: new Date('2026-01-01T12:00:00Z'),
    };
}
