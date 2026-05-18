import { describe, expect, it } from 'vitest';

import { normalizeDescription, tokenizeDescription } from '../../../src/filters/preprocess';
import { createTextProcessingData } from '../../../src/types/TextProcessingData';

describe('normalizeDescription', () => {
    it('recorta y convierte a minusculas', () => {
        const ctx = createTextProcessingData('  Hola Mundo  ');
        const out = normalizeDescription(ctx);
        expect(out.normalizedText).toBe('hola mundo');
        expect(out.description).toBe('  Hola Mundo  ');
    });

    it('colapsa espacios internos', () => {
        const ctx = createTextProcessingData('uno    dos\t\ntres');
        const out = normalizeDescription(ctx);
        expect(out.normalizedText).toBe('uno dos tres');
    });
});

describe('tokenizeDescription', () => {
    it('divide por espacios cuando hay normalizedText', () => {
        const ctx = {
            ...createTextProcessingData('x'),
            normalizedText: '  aa   bb  cc ',
        };
        const out = tokenizeDescription(ctx);
        expect(out.tokens).toEqual(['aa', 'bb', 'cc']);
    });

    it('devuelve array vacio si normalizedText esta ausente', () => {
        const ctx = createTextProcessingData('algo');
        const out = tokenizeDescription(ctx);
        expect(out.tokens).toEqual([]);
    });

    it('devuelve array vacio si normalizedText es string vacio', () => {
        const ctx = {
            ...createTextProcessingData('x'),
            normalizedText: '',
        };
        const out = tokenizeDescription(ctx);
        expect(out.tokens).toEqual([]);
    });
});
