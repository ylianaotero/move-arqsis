import { PipelineGoodsClassifier, type GoodsClassifier } from '@move/bookings';
import type { MoveCategory } from '@move/shared/domain';

import {
    buildClassificationStrategy,
    resolveClassificationStrategyId,
    type ClassificationStrategyId,
    type StrategyProviders,
} from './classificationStrategy';

export interface CreateGoodsClassifierOptions {
    /** If not provided, resolved dynamically from the environment variable. */
    strategyId?: ClassificationStrategyId;
    providers?: StrategyProviders;
    env?: NodeJS.ProcessEnv;
}

/**
 * Builds the {@link GoodsClassifier} consumed by the use case, choosing the strategy dynamically
 * (env var) and mounting it on the Pipes & Filters pipeline (ADR 003).
 */
export async function createGoodsClassifier(
    categories: MoveCategory[],
    options: CreateGoodsClassifierOptions = {}
): Promise<GoodsClassifier> {
    const strategyId = options.strategyId ?? resolveClassificationStrategyId(options.env);
    const strategy = await buildClassificationStrategy(strategyId, categories, options.providers);
    return new PipelineGoodsClassifier(strategy);
}
