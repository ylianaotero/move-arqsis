import { describe, expect, it } from 'vitest';

import {
    buildQueryPage,
    collectPageValidationErrors,
    compareByCreatedAtAsc,
    compareByCreatedAtDesc,
    pageOffset,
    slicePage,
} from '../../application/pagination';

describe('pagination', () => {
    it('computes page offset from 1-based page numbers', () => {
        expect(pageOffset(1, 50)).toBe(0);
        expect(pageOffset(2, 50)).toBe(50);
    });

    it('builds query page metadata', () => {
        expect(buildQueryPage(['a', 'b'], 1, 2, 5)).toEqual({
            items: ['a', 'b'],
            page: 1,
            pageSize: 2,
            totalItems: 5,
            totalPages: 3,
        });
        expect(buildQueryPage([], 1, 50, 0)).toMatchObject({ totalPages: 0 });
    });

    it('slices in-memory collections by page', () => {
        expect(slicePage(['a', 'b', 'c', 'd'], 2, 2)).toEqual(['c', 'd']);
    });

    it('sorts by createdAt desc with id tiebreaker', () => {
        const createdAt = new Date('2026-02-01T12:00:00Z');
        const items = [
            { id: 'b-a', createdAt },
            { id: 'b-z', createdAt },
        ].sort(compareByCreatedAtDesc);

        expect(items.map((item) => item.id)).toEqual(['b-z', 'b-a']);
        expect(items.sort(compareByCreatedAtAsc).map((item) => item.id)).toEqual(['b-a', 'b-z']);
    });

    it('collects page validation errors', () => {
        expect(collectPageValidationErrors(1, 50)).toEqual([]);
        expect(collectPageValidationErrors(0, 50)).toContain(
            'page must be an integer greater than or equal to 1.'
        );
        expect(collectPageValidationErrors(1, 0)).toContain(
            'pageSize must be an integer between 1 and 100.'
        );
    });
});
