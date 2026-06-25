import { createClassificationFilter } from './filters/classify';
import { normalizeDescription, tokenizeDescription } from './filters/preprocess';
import { InMemoryQueueAdapter } from './queues/InMemoryQueueAdapter';
import type { IQueue } from './queues/IQueue';
import { Pipeline } from './pipeline/Pipeline';
import type { ClassificationStrategy } from './classification/ClassificationStrategy';
import { createTextProcessingData, type TextProcessingData } from './types/TextProcessingData';

export type { FilterFunction, SyncFilterFunction } from './pipeline/Pipeline';
export { Pipeline } from './pipeline/Pipeline';
export type { IQueue } from './queues/IQueue';
export { InMemoryQueueAdapter } from './queues/InMemoryQueueAdapter';
export type { TextProcessingData as ProcessingContext } from './types/TextProcessingData';
export { createTextProcessingData, createTextProcessingData as initialContext } from './types/TextProcessingData';
export type { ClassificationResult } from './types/ClassificationResult';
export type { ClassificationStrategy } from './classification/ClassificationStrategy';
export { KeywordHeuristicStrategy } from './classification/strategies/KeywordHeuristicStrategy';
export type { KeywordRule, WeightedKeyword } from './classification/strategies/KeywordHeuristicStrategy';
export { SemanticSearchStrategy } from './classification/strategies/SemanticSearchStrategy';
export type { SemanticCategory, SemanticSearchOptions } from './classification/strategies/SemanticSearchStrategy';
export type { EmbeddingProvider } from './classification/embeddings/EmbeddingProvider';
export { TransformersEmbeddingProvider } from './classification/embeddings/TransformersEmbeddingProvider';
export { cosineSimilarity } from './classification/embeddings/cosineSimilarity';
export { LocalLlmClassificationStrategy } from './classification/strategies/LocalLlmClassificationStrategy';
export type { LlmCategory, LlmCatalogEntry } from './classification/strategies/LocalLlmClassificationStrategy';
export type { LlmProvider } from './classification/llm/LlmProvider';
export { OllamaLlmProvider } from './classification/llm/OllamaLlmProvider';
export type { OllamaLlmProviderConfig } from './classification/llm/OllamaLlmProvider';
export { buildClassificationPrompt } from './classification/llm/buildClassificationPrompt';
export { parseCategoryFromLlmResponse } from './classification/llm/parseCategoryFromLlmResponse';
export { normalizeDescription, tokenizeDescription } from './filters/preprocess';
export { createClassificationFilter } from './filters/classify';

export type QueueFactory<T> = (name: string) => IQueue<T>;

/**
 * Preprocessing-only pipeline: [normalize → tokenize].
 * For full classification use {@link createClassificationPipeline}.
 */
export function createPreprocessingPipeline(
    queueFactory: QueueFactory<TextProcessingData> = (name) => new InMemoryQueueAdapter<TextProcessingData>(name)
): Pipeline<TextProcessingData> {
    return new Pipeline<TextProcessingData>([normalizeDescription, tokenizeDescription], queueFactory);
}

/**
 * Full pipeline: [normalize → tokenize → classify].
 *
 * The **`finalOutput`** event includes {@link TextProcessingData.classification} with the category (or null)
 * and `strategyId` for traceability.
 */
export function createClassificationPipeline(
    strategy: ClassificationStrategy,
    queueFactory: QueueFactory<TextProcessingData> = (name) => new InMemoryQueueAdapter<TextProcessingData>(name)
): Pipeline<TextProcessingData> {
    return new Pipeline<TextProcessingData>(
        [normalizeDescription, tokenizeDescription, createClassificationFilter(strategy)],
        queueFactory
    );
}
