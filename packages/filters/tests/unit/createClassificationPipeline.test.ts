import { describe, expect, it } from 'vitest';

import {
    createClassificationPipeline,
    KeywordHeuristicStrategy,
    LocalLlmClassificationStrategy,
    SemanticSearchStrategy,
} from '../../src/index';
import { createStubLlmProvider } from '../doubles/stubLlmProvider';
import { createTextProcessingData, type TextProcessingData } from '../../src/types/TextProcessingData';
import { createStubEmbeddingProvider } from '../doubles/stubEmbeddingProvider';

describe('createClassificationPipeline', () => {
    it('emite finalOutput con classification tras preprocess', async () => {
        const strategy = new KeywordHeuristicStrategy([
            { categoryId: 'fragil', keywords: ['vidrio', 'cristal'] },
            { categoryId: 'pesado', keywords: ['piano'] },
        ]);

        const pipeline = createClassificationPipeline(strategy);

        const outputPromise = new Promise<TextProcessingData>((resolve, reject) => {
            pipeline.once('finalOutput', resolve);
            pipeline.once('errorInFilter', reject);
        });

        await pipeline.processInput(createTextProcessingData('  envío de VIDRIO templado  '));
        const result = await outputPromise;

        expect(result.normalizedText).toBe('envío de vidrio templado');
        expect(result.tokens).toContain('vidrio');
        expect(result.classification?.categoryId).toBe('fragil');
        expect(result.classification?.strategyId).toBe('keyword-heuristic');
    });

    it('emite finalOutput con estrategia de búsqueda semántica', async () => {
        const provider = createStubEmbeddingProvider([
            { contains: 'vidrio', vector: [1, 0] },
            { contains: 'cristal', vector: [1, 0] },
            { contains: 'piano', vector: [0, 1] },
        ]);

        const strategy = await SemanticSearchStrategy.create(
            [
                { categoryId: 'fragil', representativeText: 'vidrio cristal fragil' },
                { categoryId: 'pesado', representativeText: 'piano instrumento pesado' },
            ],
            provider
        );

        const pipeline = createClassificationPipeline(strategy);

        const outputPromise = new Promise<TextProcessingData>((resolve, reject) => {
            pipeline.once('finalOutput', resolve);
            pipeline.once('errorInFilter', reject);
        });

        await pipeline.processInput(createTextProcessingData('envío de VIDRIO templado'));
        const result = await outputPromise;

        expect(result.classification?.categoryId).toBe('fragil');
        expect(result.classification?.strategyId).toBe('semantic-search');
    });

    it('emite finalOutput con estrategia de LLM local', async () => {
        const strategy = new LocalLlmClassificationStrategy(
            [
                { categoryId: 'fragil', label: 'vidrio, cristal, frágil' },
                { categoryId: 'pesado', label: 'piano, instrumento pesado' },
            ],
            createStubLlmProvider('fragil')
        );

        const pipeline = createClassificationPipeline(strategy);

        const outputPromise = new Promise<TextProcessingData>((resolve, reject) => {
            pipeline.once('finalOutput', resolve);
            pipeline.once('errorInFilter', reject);
        });

        await pipeline.processInput(createTextProcessingData('envío de vidrio templado'));
        const result = await outputPromise;

        expect(result.classification?.categoryId).toBe('fragil');
        expect(result.classification?.strategyId).toBe('local-llm');
    });
});
