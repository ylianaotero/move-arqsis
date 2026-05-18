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
export type { KeywordRule } from './classification/strategies/KeywordHeuristicStrategy';
export { SemanticSearchStrategy } from './classification/strategies/SemanticSearchStrategy';
export type { SemanticCategory, SemanticSearchOptions } from './classification/strategies/SemanticSearchStrategy';
export type { EmbeddingProvider } from './classification/embeddings/EmbeddingProvider';
export { TransformersEmbeddingProvider } from './classification/embeddings/TransformersEmbeddingProvider';
export { cosineSimilarity } from './classification/embeddings/cosineSimilarity';
export { LocalLlmClassificationStrategy } from './classification/strategies/LocalLlmClassificationStrategy';
export type { LlmCategory } from './classification/strategies/LocalLlmClassificationStrategy';
export type { LlmProvider } from './classification/llm/LlmProvider';
export { OllamaLlmProvider } from './classification/llm/OllamaLlmProvider';
export type { OllamaLlmProviderConfig } from './classification/llm/OllamaLlmProvider';
export { buildClassificationPrompt } from './classification/llm/buildClassificationPrompt';
export { parseCategoryFromLlmResponse } from './classification/llm/parseCategoryFromLlmResponse';
export { normalizeDescription, tokenizeDescription } from './filters/preprocess';
export { createClassificationFilter } from './filters/classify';

export type QueueFactory<T> = (name: string) => IQueue<T>;

/**
 * Pipeline solo preprocesamiento: [normalize → tokenize].
 * Para clasificación completa usar {@link createClassificationPipeline}.
 */
export function createPreprocessingPipeline(
    queueFactory: QueueFactory<TextProcessingData> = (name) => new InMemoryQueueAdapter<TextProcessingData>(name)
): Pipeline<TextProcessingData> {
    return new Pipeline<TextProcessingData>([normalizeDescription, tokenizeDescription], queueFactory);
}

/**
 * Pipeline completo: [normalize → tokenize → classify].
 *
 * El evento **`finalOutput`** incluye {@link TextProcessingData.classification} con la categoría (o null)
 * y `strategyId` para trazabilidad.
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
