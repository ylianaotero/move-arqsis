import { describe, expect, it } from 'vitest';

import { KeywordHeuristicStrategy } from '../../../../src/classification/strategies/KeywordHeuristicStrategy';
import { normalizeDescription } from '../../../../src/filters/preprocess';
import { createTextProcessingData } from '../../../../src/types/TextProcessingData';

describe('KeywordHeuristicStrategy', () => {
    it('suma apariciones por categoría y elige la de mayor puntaje', () => {
        const strategy = new KeywordHeuristicStrategy([
            { categoryId: 'cat-muebles', keywords: ['mesa', 'silla'] },
            { categoryId: 'cat-ropa', keywords: ['camisa'] },
        ]);

        const ctx = normalizeDescription(createTextProcessingData('una MESA de roble'));
        const result = strategy.classify(ctx);

        expect(result.categoryId).toBe('cat-muebles');
        expect(result.strategyId).toBe('keyword-heuristic');
    });

    it('elige la categoría con más apariciones totales de keywords', () => {
        const strategy = new KeywordHeuristicStrategy([
            { categoryId: 'pocos', keywords: ['a'] },
            { categoryId: 'muchos', keywords: ['b'] },
        ]);

        const ctx = normalizeDescription(createTextProcessingData('b b b a'));
        const result = strategy.classify(ctx);

        expect(result.categoryId).toBe('muchos');
    });

    it('acumula varias keywords de la misma regla hacia el mismo categoryId', () => {
        const strategy = new KeywordHeuristicStrategy([
            {
                categoryId: 'muebles',
                keywords: ['mesa', 'silla'],
            },
        ]);

        const ctx = normalizeDescription(createTextProcessingData('mesa y silla de roble'));
        const result = strategy.classify(ctx);

        expect(result.categoryId).toBe('muebles');
    });

    it('devuelve categoryId null si no hay ninguna keyword presente', () => {
        const strategy = new KeywordHeuristicStrategy([{ categoryId: 'x', keywords: ['zzz'] }]);
        const ctx = normalizeDescription(createTextProcessingData('sin palabras clave'));
        const result = strategy.classify(ctx);

        expect(result.categoryId).toBeNull();
        expect(result.strategyId).toBe('keyword-heuristic');
    });

    it('acepta id personalizado', () => {
        const strategy = new KeywordHeuristicStrategy([], 'mi-heuristica');
        const ctx = normalizeDescription(createTextProcessingData('x'));
        expect(strategy.classify(ctx).strategyId).toBe('mi-heuristica');
    });
});
