/**
 * Abstracción para obtener vectores de texto (embeddings) usados en búsqueda semántica.
 */
export interface EmbeddingProvider {
    embed(text: string): Promise<number[]>;
}
