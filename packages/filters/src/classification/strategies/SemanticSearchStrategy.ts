import type { ClassificationStrategy } from '../ClassificationStrategy';
import type { EmbeddingProvider } from '../embeddings/EmbeddingProvider';
import { cosineSimilarity } from '../embeddings/cosineSimilarity';
import type { ClassificationResult } from '../../types/ClassificationResult';
import type { TextProcessingData } from '../../types/TextProcessingData';

export type SemanticCategory = {
    categoryId: string;
    /** Name, description and examples of the MOVE category. */
    representativeText: string;
};

export type SemanticSearchOptions = {
    /**
     * Minimum cosine similarity (0–1) to accept a category.
     * Below it, `categoryId: null` is returned.
     */
    minSimilarity?: number;
};

type IndexedCategory = {
    categoryId: string;
    vector: number[];
};

/**
 * Compares the description's embedding against
 * vectors of each category and picks the highest cosine similarity.
 */
export class SemanticSearchStrategy implements ClassificationStrategy {
    readonly id: string;

    private constructor(
        private indexedCategories: IndexedCategory[],
        private readonly embeddingProvider: EmbeddingProvider,
        private readonly options: SemanticSearchOptions,
        id: string
    ) {
        this.id = id;
    }

    /** Recomputes category embeddings when the catalog changes at runtime. */
    async refreshCategories(categories: SemanticCategory[]): Promise<void> {
        const indexedCategories: IndexedCategory[] = [];

        for (const category of categories) {
            const vector = await this.embeddingProvider.embed(category.representativeText);
            indexedCategories.push({ categoryId: category.categoryId, vector });
        }

        this.indexedCategories = indexedCategories;
    }

    /**
     * Computes embeddings of the categories.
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

    /** Returns the top-K categories by cosine similarity (for LLM shortlisting). */
    async rankTopK(queryText: string, topK: number): Promise<{ categoryId: string; score: number }[]> {
        if (queryText.length === 0 || this.indexedCategories.length === 0 || topK <= 0) {
            return [];
        }

        const queryVector = await this.embeddingProvider.embed(queryText);
        const scored = this.indexedCategories.map((indexed) => ({
            categoryId: indexed.categoryId,
            score: cosineSimilarity(queryVector, indexed.vector),
        }));

        return scored.sort((a, b) => b.score - a.score).slice(0, topK);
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
