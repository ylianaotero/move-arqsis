import { describe, expect, it } from 'vitest';

import { CatalogNotFoundError, CatalogValidationError } from '../../src/domain/errors';

describe('CatalogValidationError', () => {
    it('keeps the list of errors and joins them in the message', () => {
        const error = new CatalogValidationError([
            'categoryId is required.',
            'categoryId does not exist in the MOVE catalog.',
        ]);

        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('CatalogValidationError');
        expect(error.errors).toEqual([
            'categoryId is required.',
            'categoryId does not exist in the MOVE catalog.',
        ]);
        expect(error.message).toBe(
            'Invalid catalog data: categoryId is required.; categoryId does not exist in the MOVE catalog.'
        );
    });
});

describe('CatalogNotFoundError', () => {
    it('keeps the given message', () => {
        const error = new CatalogNotFoundError('Pre-registered good does not exist.');

        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('CatalogNotFoundError');
        expect(error.message).toBe('Pre-registered good does not exist.');
    });
});
