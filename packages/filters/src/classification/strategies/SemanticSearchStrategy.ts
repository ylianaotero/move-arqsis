import type { ClassificationStrategy } from '../ClassificationStrategy';
import type { EmbeddingProvider } from '../embeddings/EmbeddingProvider';
import { cosineSimilarity } from '../embeddings/cosineSimilarity';
import type { ClassificationResult } from '../../types/ClassificationResult';
import type { TextProcessingData } from '../../types/TextProcessingData';

export type SemanticCategory = {
    categoryId: string;
    /** Nombre, descripción y ejemplos de la categoría MOVE. */
    representativeText: string;
};

export type SemanticSearchOptions = {
    /**
     * Mínimo de similitud coseno (0–1) para aceptar una categoría.
     * Por debajo se devuelve `categoryId: null`.
     */
    minSimilarity?: number;
};

type IndexedCategory = {
    categoryId: string;
    vector: number[];
};

/**
 * Compara el embedding de la descripción contra
 * vectores de cada categoría y elige la mayor similitud coseno.
 */
export class SemanticSearchStrategy implements ClassificationStrategy {
    readonly id: string;

    private constructor(
        private readonly indexedCategories: IndexedCategory[],
        private readonly embeddingProvider: EmbeddingProvider,
        private readonly options: SemanticSearchOptions,
        id: string
    ) {
        this.id = id;
    }

    /**
     * Calcula embeddings de las categorías.
     */
    static async create(
        categories: SemanticCategory[],
        embeddingProvider: EmbeddingProvider,
        options: SemanticSearchOptions = {},
        id = 'semantic-search'
    ): Promise<SemanticSearchStrategy> {
        const indexedCategories: IndexedCategory[] = [];

        for (const category of categories) {
            const vector = await embeddingProvider.embed(category.representativeText);
            indexedCategories.push({ categoryId: category.categoryId, vector });
        }

        return new SemanticSearchStrategy(indexedCategories, embeddingProvider, options, id);
    }

    classify(data: TextProcessingData): Promise<ClassificationResult> {
        const queryText = data.normalizedText ?? data.description.trim();
        return this.classifyQuery(queryText);
    }

    private async classifyQuery(queryText: string): Promise<ClassificationResult> {
        if (queryText.length === 0 || this.indexedCategories.length === 0) {
            return { categoryId: null, strategyId: this.id };
        }

        const queryVector = await this.embeddingProvider.embed(queryText);
        const minSimilarity = this.options.minSimilarity ?? 0;

        let bestCategoryId: string | null = null;
        let bestScore = -1;

        for (const indexed of this.indexedCategories) {
            const score = cosineSimilarity(queryVector, indexed.vector);
            if (score > bestScore) {
                bestScore = score;
                bestCategoryId = indexed.categoryId;
            }
        }

        if (bestScore < minSimilarity) {
            return { categoryId: null, strategyId: this.id };
        }

        return { categoryId: bestCategoryId, strategyId: this.id };
    }
}
