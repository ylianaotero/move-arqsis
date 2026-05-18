import { describe, expect, it } from 'vitest';

import { cosineSimilarity } from '../../../../src/classification/embeddings/cosineSimilarity';

describe('cosineSimilarity', () => {
    it('devuelve 1 para vectores idénticos normalizados', () => {
        expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBe(1);
    });

    it('devuelve 0 para vectores ortogonales', () => {
        expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    });

    it('devuelve 0 si las dimensiones no coinciden', () => {
        expect(cosineSimilarity([1], [1, 0])).toBe(0);
    });
});
