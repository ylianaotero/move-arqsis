import {
    KeywordHeuristicStrategy,
    LocalLlmClassificationStrategy,
    SemanticSearchStrategy,
} from '@move/filters';
import type { MoveCategory } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import {
    buildClassificationStrategy,
    CLASSIFICATION_STRATEGY_ENV_VAR,
    DEFAULT_CLASSIFICATION_STRATEGY_ID,
    resolveClassificationStrategyId,
} from '../../src/composition/classificationStrategy';
import { createStubEmbeddingProvider, createStubLlmProvider } from '../doubles/stubProviders';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

describe('resolveClassificationStrategyId', () => {
    it('usa el default cuando la variable no está definida', () => {
        expect(resolveClassificationStrategyId({})).toBe(DEFAULT_CLASSIFICATION_STRATEGY_ID);
    });

    it('resuelve cada valor válido (case-insensitive y con espacios)', () => {
        expect(resolveClassificationStrategyId({ [CLASSIFICATION_STRATEGY_ENV_VAR]: 'keyword' })).toBe('keyword');
        expect(resolveClassificationStrategyId({ [CLASSIFICATION_STRATEGY_ENV_VAR]: ' SEMANTIC ' })).toBe('semantic');
        expect(resolveClassificationStrategyId({ [CLASSIFICATION_STRATEGY_ENV_VAR]: 'LLM' })).toBe('llm');
    });

    it('falla ante un valor inválido', () => {
        expect(() => resolveClassificationStrategyId({ [CLASSIFICATION_STRATEGY_ENV_VAR]: 'foo' })).toThrow(
            CLASSIFICATION_STRATEGY_ENV_VAR
        );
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
            llmProvider: createStubLlmProvider('56'),
        });
        expect(strategy).toBeInstanceOf(LocalLlmClassificationStrategy);
        expect(strategy.id).toBe('local-llm');
    });
});
