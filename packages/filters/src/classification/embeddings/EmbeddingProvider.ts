/**
 * Abstraction to obtain text vectors (embeddings) used in semantic search.
 */
export interface EmbeddingProvider {
    embed(text: string): Promise<number[]>;
}
