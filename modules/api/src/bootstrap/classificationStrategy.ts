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

/** Classification strategies compared by R10. */
export type ClassificationStrategyId = 'keyword' | 'semantic' | 'llm';

export const CLASSIFICATION_STRATEGY_ENV_VAR = 'MOVE_CLASSIFICATION_STRATEGY';

/** keyword is the default because it does not depend on external services (Ollama/embeddings). */
export const DEFAULT_CLASSIFICATION_STRATEGY_ID: ClassificationStrategyId = 'keyword';

const VALID_STRATEGY_IDS: readonly ClassificationStrategyId[] = ['keyword', 'semantic', 'llm'];

function isValidStrategyId(value: string): value is ClassificationStrategyId {
    return (VALID_STRATEGY_IDS as readonly string[]).includes(value);
}

/**
 * Resolves the classification strategy dynamically from the {@link CLASSIFICATION_STRATEGY_ENV_VAR}
 * environment variable. If it is not set, uses the default; if it has an invalid value, fails
 * explicitly so as not to classify with an unexpected strategy.
 */
export function resolveClassificationStrategyId(
    env: NodeJS.ProcessEnv = process.env
): ClassificationStrategyId {
    const raw = env[CLASSIFICATION_STRATEGY_ENV_VAR]?.trim().toLowerCase();
    if (!raw) {
        return DEFAULT_CLASSIFICATION_STRATEGY_ID;
    }
    if (isValidStrategyId(raw)) {
        return raw;
    }
    throw new Error(
        `Invalid value for ${CLASSIFICATION_STRATEGY_ENV_VAR}: "${raw}". Use: ${VALID_STRATEGY_IDS.join(' | ')}.`
    );
}

/** Injectable external providers (useful for tests and to avoid coupling to implementations). */
export interface StrategyProviders {
    embeddingProvider?: EmbeddingProvider;
    llmProvider?: LlmProvider;
}

/**
 * Builds the concrete {@link ClassificationStrategy} from the id and the MOVE catalog.
 * The Strategy pattern (ADR 003) allows swapping them without touching the rest of the flow (R10).
 */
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
                    label: `${category.nameEs} (${category.nameEn})`,
                })),
                providers.llmProvider ?? new OllamaLlmProvider()
            );
    }
}
