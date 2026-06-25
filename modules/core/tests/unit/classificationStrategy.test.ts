import {
    KeywordHeuristicStrategy,
    LocalLlmClassificationStrategy,
    SemanticSearchStrategy,
} from '@move/filters';
import type { MoveCategory } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import {
    buildClassificationStrategy,
    DEFAULT_INDIVIDUAL_CLASSIFICATION_STRATEGY_ID,
    INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR,
    parseStrategyId,
    refreshClassificationStrategy,
    resolveIndividualClassificationStrategyId,
} from '../../src/bootstrap/classificationStrategy';
import { createGoodsClassifier } from '../../src/bootstrap/goodsClassifier';
import { createStubEmbeddingProvider, createStubLlmProvider } from '../doubles/stubProviders';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

describe('default classification strategy (F4.1)', () => {
    it('individual bookings default to keyword', () => {
        expect(DEFAULT_INDIVIDUAL_CLASSIFICATION_STRATEGY_ID).toBe('keyword');
    });
});

describe('resolveIndividualClassificationStrategyId', () => {
    it('usa el default cuando la variable no está definida', () => {
        expect(resolveIndividualClassificationStrategyId({})).toBe(DEFAULT_INDIVIDUAL_CLASSIFICATION_STRATEGY_ID);
    });

    it('resuelve su propia variable (case-insensitive y con espacios)', () => {
        expect(
            resolveIndividualClassificationStrategyId({ [INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR]: ' KEYWORD ' })
        ).toBe('keyword');
    });

    it('falla ante un valor inválido', () => {
        expect(() =>
            resolveIndividualClassificationStrategyId({ [INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR]: 'foo' })
        ).toThrow(INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR);
    });
});

describe('parseStrategyId', () => {
    it('resuelve cada valor válido (case-insensitive y con espacios)', () => {
        expect(parseStrategyId('keyword')).toBe('keyword');
        expect(parseStrategyId(' SEMANTIC ')).toBe('semantic');
        expect(parseStrategyId('LLM')).toBe('llm');
    });

    it('falla ante un valor inválido', () => {
        expect(() => parseStrategyId('foo')).toThrow('foo');
    });
});

describe('buildClassificationStrategy', () => {
    it('construye la estrategia heurística', async () => {
        const strategy = await buildClassificationStrategy('keyword', CATEGORIES);
        expect(strategy).toBeInstanceOf(KeywordHeuristicStrategy);
        expect(strategy.id).toBe('keyword-heuristic');
    });

    it('construye la estrategia de búsqueda semántica con el provider inyectado', async () => {
        const strategy = await buildClassificationStrategy('semantic', CATEGORIES, {
            embeddingProvider: createStubEmbeddingProvider(),
        });
        expect(strategy).toBeInstanceOf(SemanticSearchStrategy);
        expect(strategy.id).toBe('semantic-search');
    });

    it('construye la estrategia de LLM local con el provider inyectado', async () => {
        const strategy = await buildClassificationStrategy('llm', CATEGORIES, {
            embeddingProvider: createStubEmbeddingProvider(),
            llmProvider: createStubLlmProvider('56'),
        });
        expect(strategy).toBeInstanceOf(LocalLlmClassificationStrategy);
        expect(strategy.id).toBe('local-llm');
    });
});

describe('refreshClassificationStrategy', () => {
    it('actualiza la estrategia keyword con categorías nuevas', async () => {
        const classifier = await createGoodsClassifier(CATEGORIES, { strategyId: 'keyword' });

        expect((await classifier.classify('violines')).categoryId).toBeNull();

        await classifier.refreshCategories([
            ...CATEGORIES,
            {
                id: '999',
                nameEn: 'Musical instruments',
                nameEs: 'Instrumentos musicales',
                description: 'violines y guitarras',
            },
        ]);

        expect((await classifier.classify('violines')).categoryId).toBe('999');
    });

    it('actualiza la estrategia llm con categorías nuevas', async () => {
        const strategy = await buildClassificationStrategy('llm', CATEGORIES, {
            embeddingProvider: createStubEmbeddingProvider(),
            llmProvider: createStubLlmProvider('999'),
        });

        await refreshClassificationStrategy(strategy, [
            ...CATEGORIES,
            {
                id: '999',
                nameEn: 'Musical instruments',
                nameEs: 'Instrumentos musicales',
                description: 'violines',
            },
        ]);

        const result = await strategy.classify({
            description: 'violines',
            normalizedText: 'violines',
            tokens: ['violines'],
        });
        expect(result.categoryId).toBe('999');
    });

    it('actualiza la estrategia semantic con categorías nuevas', async () => {
        const strategy = await buildClassificationStrategy('semantic', CATEGORIES, {
            embeddingProvider: createStubEmbeddingProvider(),
        });

        await expect(
            refreshClassificationStrategy(strategy, [
                ...CATEGORIES,
                {
                    id: '999',
                    nameEn: 'Musical instruments',
                    nameEs: 'Instrumentos musicales',
                    description: 'violines',
                },
            ])
        ).resolves.toBeUndefined();
    });
});
