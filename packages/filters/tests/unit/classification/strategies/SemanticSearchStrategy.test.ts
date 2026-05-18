import { describe, expect, it } from 'vitest';

import { SemanticSearchStrategy } from '../../../../src/classification/strategies/SemanticSearchStrategy';
import { normalizeDescription } from '../../../../src/filters/preprocess';
import { createTextProcessingData } from '../../../../src/types/TextProcessingData';
import { createStubEmbeddingProvider } from '../../../doubles/stubEmbeddingProvider';

const embeddingProvider = createStubEmbeddingProvider([
    { contains: 'electron', vector: [1, 0, 0] },
    { contains: 'monitor', vector: [1, 0, 0] },
    { contains: 'laptop', vector: [1, 0, 0] },
    { contains: 'mueble', vector: [0, 1, 0] },
    { contains: 'sillon', vector: [0, 1, 0] },
    { contains: 'mesa', vector: [0, 1, 0] },
    { contains: 'medic', vector: [0, 0, 1] },
    { contains: 'farmacia', vector: [0, 0, 1] },
]);

const categories = [
    {
        categoryId: 'electronics',
        representativeText: 'electronicos monitor laptop computadora',
    },
    {
        categoryId: 'furniture',
        representativeText: 'muebles sillon mesa sofa',
    },
    {
        categoryId: 'medical',
        representativeText: 'medicamentos farmacia hospital',
    },
];

describe('SemanticSearchStrategy', () => {
    it('elige la categoría con mayor similitud semántica', async () => {
        const strategy = await SemanticSearchStrategy.create(categories, embeddingProvider);

        const ctx = normalizeDescription(
            createTextProcessingData('necesito enviar un monitor y una laptop')
        );
        const result = await strategy.classify(ctx);

        expect(result.categoryId).toBe('electronics');
        expect(result.strategyId).toBe('semantic-search');
    });

    it('puede clasificar por proximidad semántica sin keyword exacta del catálogo', async () => {
        const strategy = await SemanticSearchStrategy.create(categories, embeddingProvider);

        const ctx = normalizeDescription(createTextProcessingData('envio de medicamentos urgentes'));
        const result = await strategy.classify(ctx);

        expect(result.categoryId).toBe('medical');
    });

    it('devuelve null si la similitud está por debajo del umbral', async () => {
        const strategy = await SemanticSearchStrategy.create(categories, embeddingProvider, {
            minSimilarity: 0.99,
        });

        const ctx = normalizeDescription(createTextProcessingData('caja sin descripcion clara'));
        const result = await strategy.classify(ctx);

        expect(result.categoryId).toBeNull();
    });

    it('devuelve null con texto vacío', async () => {
        const strategy = await SemanticSearchStrategy.create(categories, embeddingProvider);
        const result = await strategy.classify(createTextProcessingData('   '));

        expect(result.categoryId).toBeNull();
    });
});
