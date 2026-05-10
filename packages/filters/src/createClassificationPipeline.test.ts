import { describe, expect, it } from 'vitest';

import { createClassificationPipeline, KeywordHeuristicStrategy } from './index';
import { createTextProcessingData, type TextProcessingData } from './types/TextProcessingData';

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
});
