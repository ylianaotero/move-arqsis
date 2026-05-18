import { describe, expect, it } from 'vitest';

import type { ClassificationStrategy } from '../../../src/classification/ClassificationStrategy';
import type { ClassificationResult } from '../../../src/types/ClassificationResult';
import { createClassificationFilter } from '../../../src/filters/classify';
import { normalizeDescription, tokenizeDescription } from '../../../src/filters/preprocess';
import { createTextProcessingData } from '../../../src/types/TextProcessingData';

describe('createClassificationFilter', () => {
    it('adjunta classification al contexto', async () => {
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

        const out = await filter(ctx);

        expect(out.classification).toEqual({ categoryId: 'cat-1', strategyId: 'stub' });
        expect(out.tokens).toEqual(['hola']);
    });
});
