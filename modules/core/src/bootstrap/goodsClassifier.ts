import { PipelineGoodsClassifier, type GoodsClassifier } from '@move/bookings';
import type { MoveCategory } from '@move/shared/domain';
import type { ClassificationStrategy } from '@move/filters';

import {
    buildClassificationStrategy,
    refreshClassificationStrategy,
    type ClassificationStrategyId,
    type StrategyProviders,
} from './classificationStrategy';

export interface CreateGoodsClassifierOptions {
    strategyId: ClassificationStrategyId;
    providers?: StrategyProviders;
}

class RefreshableGoodsClassifier implements GoodsClassifier {
    constructor(
        private readonly pipeline: PipelineGoodsClassifier,
        private readonly strategy: ClassificationStrategy
    ) {}

    classify(description: string) {
        return this.pipeline.classify(description);
    }

    refreshCategories(categories: MoveCategory[]): Promise<void> {
        return refreshClassificationStrategy(this.strategy, categories);
    }
}

/** Builds the {@link GoodsClassifier} for the given strategy id. */
export async function createGoodsClassifier(
    categories: MoveCategory[],
    options: CreateGoodsClassifierOptions
): Promise<GoodsClassifier> {
    const strategy = await buildClassificationStrategy(options.strategyId, categories, options.providers);
    return new RefreshableGoodsClassifier(new PipelineGoodsClassifier(strategy), strategy);
}
