import { describe, expect, it } from 'vitest';

import { createClassificationFilter } from './classify';
import type { ClassificationStrategy } from '../classification/ClassificationStrategy';
import type { ClassificationResult } from '../types/ClassificationResult';
import { createTextProcessingData } from '../types/TextProcessingData';
import { normalizeDescription, tokenizeDescription } from './preprocess';

describe('createClassificationFilter', () => {
    it('adjunta classification al contexto', () => {
        const strategy: ClassificationStrategy = {
            id: 'stub',
            classify(): ClassificationResult {
                return { categoryId: 'cat-1', strategyId: 'stub' };
            },
        };

        const filter = createClassificationFilter(strategy);
        let ctx = createTextProcessingData('hola');
        ctx = normalizeDescription(ctx);
        ctx = tokenizeDescription(ctx);

        const out = filter(ctx);

        expect(out.classification).toEqual({ categoryId: 'cat-1', strategyId: 'stub' });
        expect(out.tokens).toEqual(['hola']);
    });
});
