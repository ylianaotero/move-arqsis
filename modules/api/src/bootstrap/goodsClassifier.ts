import { PipelineGoodsClassifier, type GoodsClassifier } from '@move/bookings';
import type { MoveCategory } from '@move/shared/domain';

import {
    buildClassificationStrategy,
    type ClassificationStrategyId,
    type StrategyProviders,
} from './classificationStrategy';

export interface CreateGoodsClassifierOptions {
    strategyId: ClassificationStrategyId;
    providers?: StrategyProviders;
}

/** Builds the {@link GoodsClassifier} for the given strategy id. */
export async function createGoodsClassifier(
    categories: MoveCategory[],
    options: CreateGoodsClassifierOptions
): Promise<GoodsClassifier> {
    const strategy = await buildClassificationStrategy(options.strategyId, categories, options.providers);
    return new PipelineGoodsClassifier(strategy);
}
