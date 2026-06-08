import { describe, expect, it } from 'vitest';

import { InMemoryCategoryUsage } from '../../src/infrastructure/InMemoryCategoryUsage';

describe('InMemoryCategoryUsage', () => {
    it('marks a category as used and reports it later', async () => {
        const categoryUsage = new InMemoryCategoryUsage();

        await categoryUsage.markUsed('56');

        await expect(categoryUsage.isUsed('56')).resolves.toBe(true);
        await expect(categoryUsage.isUsed('166')).resolves.toBe(false);
    });
});
