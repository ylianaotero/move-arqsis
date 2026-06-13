import { describe, expect, it } from 'vitest';

import { createGood, createPreClassifiedGood } from '../../../src/domain/Good';

describe('createGood', () => {
    it('starts with a null category and keeps the input data', () => {
        expect(createGood({ description: 'dos monitores', value: 500, size: 2 })).toEqual({
            description: 'dos monitores',
            value: 500,
            size: 2,
            categoryId: null,
        });
    });

    it('leaves value and size undefined when not provided', () => {
        expect(createGood({ description: 'una silla' })).toEqual({
            description: 'una silla',
            value: undefined,
            size: undefined,
            categoryId: null,
        });
    });
});

describe('createPreClassifiedGood', () => {
    it('keeps the provided category and data', () => {
        expect(
            createPreClassifiedGood({ description: 'Monitor HP', categoryId: '56', value: 500, size: 2 })
        ).toEqual({
            description: 'Monitor HP',
            categoryId: '56',
            value: 500,
            size: 2,
        });
    });

    it('leaves value and size undefined when not provided', () => {
        expect(createPreClassifiedGood({ description: 'Silla', categoryId: '166' })).toEqual({
            description: 'Silla',
            categoryId: '166',
            value: undefined,
            size: undefined,
        });
    });
});
