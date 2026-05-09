import { normalizeDescription, tokenizeDescription } from './filters/preprocess';
import { InMemoryQueueAdapter } from './queues/InMemoryQueueAdapter';
import type { IQueue } from './queues/IQueue';
import { Pipeline } from './pipeline/Pipeline';
import { createTextProcessingData, type TextProcessingData } from './types/TextProcessingData';

export type { FilterFunction } from './pipeline/Pipeline';
export { Pipeline } from './pipeline/Pipeline';
export type { IQueue } from './queues/IQueue';
export { InMemoryQueueAdapter } from './queues/InMemoryQueueAdapter';
export type { TextProcessingData as ProcessingContext } from './types/TextProcessingData';
export { createTextProcessingData as initialContext } from './types/TextProcessingData';
export { normalizeDescription, tokenizeDescription } from './filters/preprocess';

export type QueueFactory<T> = (name: string) => IQueue<T>;

/**
 * Arma el pipeline de preprocesamiento [normalize → tokenize] con colas en memoria.
 *
 * El evento **`finalOutput`** entrega un {@link TextProcessingData} con `normalizedText` y `tokens`.
 * El paso de clasificación (que será Strategy) queda fuera de este paquete.
 *
 * @param queueFactory - Opcional; por defecto {@link InMemoryQueueAdapter} por nombre de cola.
 */
export function createPreprocessingPipeline(
    queueFactory: QueueFactory<TextProcessingData> = (name) => new InMemoryQueueAdapter<TextProcessingData>(name)
): Pipeline<TextProcessingData> {
    return new Pipeline<TextProcessingData>([normalizeDescription, tokenizeDescription], queueFactory);
}
