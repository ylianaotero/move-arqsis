import {
    createClassificationPipeline,
    createTextProcessingData,
    type ClassificationStrategy,
    type Pipeline,
    type ProcessingContext,
} from '@move/filters';

import type { GoodsClassification, GoodsClassifier } from '../application/ports/GoodsClassifier';

/**
 * Adapter implementing the {@link GoodsClassifier} port on top of the `@move/filters` pipeline
 * (Pipes & Filters + Strategy, ADR 003). The concrete strategy (local generative AI, semantic
 * search, heuristic) is injected, so the bookings module is not coupled to any of them and they
 * can be swapped for the R10 experiment.
 */
export class PipelineGoodsClassifier implements GoodsClassifier {
    private readonly pipeline: Pipeline<ProcessingContext>;

    constructor(private readonly strategy: ClassificationStrategy) {
        this.pipeline = createClassificationPipeline(strategy);
    }

    classify(description: string): Promise<GoodsClassification> {
        return new Promise<GoodsClassification>((resolve, reject) => {
            const onFinal = (data: ProcessingContext): void => {
                cleanup();
                resolve({
                    categoryId: data.classification?.categoryId ?? null,
                    strategyId: data.classification?.strategyId ?? this.strategy.id,
                });
            };
            const onError = (err: unknown): void => {
                cleanup();
                reject(err instanceof Error ? err : new Error(String(err)));
            };
            const cleanup = (): void => {
                this.pipeline.off('finalOutput', onFinal);
                this.pipeline.off('errorInFilter', onError);
            };

            this.pipeline.once('finalOutput', onFinal);
            this.pipeline.once('errorInFilter', onError);
            void this.pipeline.processInput(createTextProcessingData(description));
        });
    }
}
