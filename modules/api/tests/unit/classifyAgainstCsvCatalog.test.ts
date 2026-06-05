import { beforeAll, describe, expect, it } from 'vitest';
import { loadMoveCategoriesFromCsv } from '@move/shared/infrastructure';
import type { MoveCategory } from '@move/shared/domain';
import type { GoodsClassifier } from '@move/bookings';

import { createGoodsClassifier } from '../../src/bootstrap/goodsClassifier';

/**
 * End-to-end of the classification path against the real MOVE catalog loaded from the CSV: it builds
 * the same keyword classifier production uses and checks that representative descriptions resolve to
 * the expected MOVE category.
 */
let categories: MoveCategory[];
let classifier: GoodsClassifier;

function idByEnglishName(nameEn: string): string {
    const category = categories.find((candidate) => candidate.nameEn === nameEn);
    if (!category) {
        throw new Error(`Category "${nameEn}" not found in the MOVE CSV catalog.`);
    }
    return category.id;
}

beforeAll(async () => {
    categories = loadMoveCategoriesFromCsv();
    classifier = await createGoodsClassifier(categories, { strategyId: 'keyword' });
});

describe('classification against the real MOVE CSV catalog (keyword strategy)', () => {
    it('loads the real catalog (more than 200 categories)', () => {
        expect(categories.length).toBeGreaterThan(200);
    });

    it('classifies a monitor description into Computer Monitors', async () => {
        const result = await classifier.classify('un monitor');

        expect(result.categoryId).toBe(idByEnglishName('Computer Monitors'));
    });

    it('classifies a makeup description into Makeup', async () => {
        const result = await classifier.classify('maquillaje');

        expect(result.categoryId).toBe(idByEnglishName('Makeup'));
    });

    it('classifies a perfume description into Perfumes & Fragrances', async () => {
        const result = await classifier.classify('un perfume');

        expect(result.categoryId).toBe(idByEnglishName('Perfumes & Fragrances'));
    });

    it('classifies a server description into Computer Servers', async () => {
        const result = await classifier.classify('un servidor');

        expect(result.categoryId).toBe(idByEnglishName('Computer Servers'));
    });

    it('returns a null category for a description unrelated to any MOVE category', async () => {
        const result = await classifier.classify('xyzzy qwerty plumbus');

        expect(result.categoryId).toBeNull();
    });

    it('reports the keyword strategy id in the result', async () => {
        const result = await classifier.classify('un monitor');

        expect(result.strategyId).toContain('keyword');
    });
});
