import {
    KeywordHeuristicStrategy,
    LocalLlmClassificationStrategy,
    SemanticSearchStrategy,
} from '@move/filters';
import type { MoveCategory } from '@move/shared/domain';
import { describe, expect, it } from 'vitest';

import {
    buildClassificationStrategy,
    COMPANY_CLASSIFICATION_STRATEGY_ENV_VAR,
    DEFAULT_COMPANY_CLASSIFICATION_STRATEGY_ID,
    DEFAULT_INDIVIDUAL_CLASSIFICATION_STRATEGY_ID,
    INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR,
    parseStrategyId,
    resolveCompanyClassificationStrategyId,
    resolveIndividualClassificationStrategyId,
} from '../../src/bootstrap/classificationStrategy';
import { createStubEmbeddingProvider, createStubLlmProvider } from '../doubles/stubProviders';

const CATEGORIES: MoveCategory[] = [
    { id: '56', nameEn: 'Computer Monitors', nameEs: 'Monitores de Computadora', description: 'monitores LED' },
    { id: '166', nameEn: 'Furniture', nameEs: 'Muebles', description: 'sofás, mesas, camas' },
];

describe('default classification strategies per use case', () => {
    it('individual bookings (F4.1) default to semantic, company bookings (F4.2) to keyword', () => {
        expect(DEFAULT_INDIVIDUAL_CLASSIFICATION_STRATEGY_ID).toBe('semantic');
        expect(DEFAULT_COMPANY_CLASSIFICATION_STRATEGY_ID).toBe('keyword');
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

describe('resolveCompanyClassificationStrategyId', () => {
    it('usa el default cuando la variable no está definida', () => {
        expect(resolveCompanyClassificationStrategyId({})).toBe(DEFAULT_COMPANY_CLASSIFICATION_STRATEGY_ID);
    });

    it('resuelve su propia variable, independiente de la de particular', () => {
        expect(
            resolveCompanyClassificationStrategyId({
                [COMPANY_CLASSIFICATION_STRATEGY_ENV_VAR]: 'semantic',
                [INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR]: 'keyword',
            })
        ).toBe('semantic');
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
            llmProvider: createStubLlmProvider('56'),
        });
        expect(strategy).toBeInstanceOf(LocalLlmClassificationStrategy);
        expect(strategy.id).toBe('local-llm');
    });
});
