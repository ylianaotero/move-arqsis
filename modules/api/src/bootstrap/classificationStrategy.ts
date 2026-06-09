import {
    KeywordHeuristicStrategy,
    LocalLlmClassificationStrategy,
    OllamaLlmProvider,
    SemanticSearchStrategy,
    TransformersEmbeddingProvider,
    type ClassificationStrategy,
    type EmbeddingProvider,
    type LlmProvider,
} from '@move/filters';
import { categoryRepresentativeText, type MoveCategory } from '@move/shared/domain';

import { deriveKeywords } from './deriveKeywords';

export type ClassificationStrategyId = 'keyword' | 'semantic' | 'llm';

/** F4.1 (cliente particular): clasifica por descripción; prioriza precisión (presupuesto holgado, R1/R10). */
export const INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR = 'MOVE_INDIVIDUAL_CLASSIFICATION_STRATEGY';
export const DEFAULT_INDIVIDUAL_CLASSIFICATION_STRATEGY_ID: ClassificationStrategyId = 'semantic';

/** F4.2 (cliente empresa): normalmente usa preregistro; cuando clasifica, prioriza latencia (R1). */
export const COMPANY_CLASSIFICATION_STRATEGY_ENV_VAR = 'MOVE_COMPANY_CLASSIFICATION_STRATEGY';
export const DEFAULT_COMPANY_CLASSIFICATION_STRATEGY_ID: ClassificationStrategyId = 'keyword';

const VALID_STRATEGY_IDS: readonly ClassificationStrategyId[] = ['keyword', 'semantic', 'llm'];

function isValidStrategyId(value: string): value is ClassificationStrategyId {
    return (VALID_STRATEGY_IDS as readonly string[]).includes(value);
}

/** Parses and validates a strategy id (case-insensitive, trimmed). Throws on an invalid value. */
export function parseStrategyId(raw: string, source = 'strategy'): ClassificationStrategyId {
    const value = raw.trim().toLowerCase();
    if (isValidStrategyId(value)) {
        return value;
    }
    throw new Error(
        `Invalid value for ${source}: "${raw}". Use: ${VALID_STRATEGY_IDS.join(' | ')}.`
    );
}

function resolveStrategyId(
    envVar: string,
    defaultId: ClassificationStrategyId,
    env: NodeJS.ProcessEnv
): ClassificationStrategyId {
    const raw = env[envVar];
    if (!raw || raw.trim().length === 0) {
        return defaultId;
    }
    return parseStrategyId(raw, envVar);
}

/** Resolves the strategy for individual bookings (F4.1) from {@link INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR}. */
export function resolveIndividualClassificationStrategyId(
    env: NodeJS.ProcessEnv = process.env
): ClassificationStrategyId {
    return resolveStrategyId(
        INDIVIDUAL_CLASSIFICATION_STRATEGY_ENV_VAR,
        DEFAULT_INDIVIDUAL_CLASSIFICATION_STRATEGY_ID,
        env
    );
}

/** Resolves the strategy for company bookings (F4.2) from {@link COMPANY_CLASSIFICATION_STRATEGY_ENV_VAR}. */
export function resolveCompanyClassificationStrategyId(
    env: NodeJS.ProcessEnv = process.env
): ClassificationStrategyId {
    return resolveStrategyId(
        COMPANY_CLASSIFICATION_STRATEGY_ENV_VAR,
        DEFAULT_COMPANY_CLASSIFICATION_STRATEGY_ID,
        env
    );
}

export interface StrategyProviders {
    embeddingProvider?: EmbeddingProvider;
    llmProvider?: LlmProvider;
}

/** Builds the concrete {@link ClassificationStrategy} from the strategy id and the MOVE categories. */
export async function buildClassificationStrategy(
    id: ClassificationStrategyId,
    categories: MoveCategory[],
    providers: StrategyProviders = {}
): Promise<ClassificationStrategy> {
    switch (id) {
        case 'keyword':
            return new KeywordHeuristicStrategy(
                categories.map((category) => ({
                    categoryId: category.id,
                    keywords: deriveKeywords(category),
                }))
            );
        case 'semantic':
            return SemanticSearchStrategy.create(
                categories.map((category) => ({
                    categoryId: category.id,
                    representativeText: categoryRepresentativeText(category),
                })),
                providers.embeddingProvider ?? new TransformersEmbeddingProvider()
            );
        case 'llm':
            return new LocalLlmClassificationStrategy(
                categories.map((category) => ({
                    categoryId: category.id,
                    label: categoryRepresentativeText(category),
                })),
                providers.llmProvider ?? new OllamaLlmProvider()
            );
    }
}
