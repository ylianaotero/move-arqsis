import type { ClassificationStrategy } from '../ClassificationStrategy';
import type { EmbeddingProvider } from '../embeddings/EmbeddingProvider';
import { TransformersEmbeddingProvider } from '../embeddings/TransformersEmbeddingProvider';
import { SemanticSearchStrategy } from './SemanticSearchStrategy';
import type { LlmProvider } from '../llm/LlmProvider';
import { buildClassificationPrompt } from '../llm/buildClassificationPrompt';
import { parseCategoryFromLlmResponse } from '../llm/parseCategoryFromLlmResponse';
import type { ClassificationResult } from '../../types/ClassificationResult';
import type { TextProcessingData } from '../../types/TextProcessingData';

/** MOVE category exposed to the LLM in the classification prompt. */
export type LlmCategory = {
    categoryId: string;
    label: string;
};

export type LlmCatalogEntry = {
    categoryId: string;
    /** Shown in the prompt (names only, no long CSV description). */
    shortLabel: string;
    /** Used to shortlist candidates before calling the LLM. */
    representativeText: string;
};

export type LocalLlmClassificationStrategyOptions = {
    shortlistSize?: number;
    embeddingProvider?: EmbeddingProvider;
};

const DEFAULT_SHORTLIST_SIZE = 25;

/**
 * Classification with local generative AI. Semantic search shortlists candidates so the
 * LLM prompt stays small; the model picks among the top-K similar categories.
 * The final category comes only from the LLM response (parsed); no semantic fallback.
 */
export class LocalLlmClassificationStrategy implements ClassificationStrategy {
    readonly id: string;
    private allowedCategoryIds: string[];
    private semanticRanker: SemanticSearchStrategy | null = null;

    constructor(
        private entries: LlmCatalogEntry[],
        private readonly llmProvider: LlmProvider,
        private readonly shortlistSize = DEFAULT_SHORTLIST_SIZE,
        id = 'local-llm'
    ) {
        this.id = id;
        this.allowedCategoryIds = entries.map((entry) => entry.categoryId);
    }

    static async create(
        entries: LlmCatalogEntry[],
        llmProvider: LlmProvider,
        options: LocalLlmClassificationStrategyOptions = {}
    ): Promise<LocalLlmClassificationStrategy> {
        const shortlistSize = options.shortlistSize ?? DEFAULT_SHORTLIST_SIZE;
        const strategy = new LocalLlmClassificationStrategy(entries, llmProvider, shortlistSize);
        const embeddingProvider = options.embeddingProvider ?? new TransformersEmbeddingProvider();

        strategy.semanticRanker = await SemanticSearchStrategy.create(
            entries.map((entry) => ({
                categoryId: entry.categoryId,
                representativeText: entry.representativeText,
            })),
            embeddingProvider,
            {},
            'llm-shortlist'
        );

        return strategy;
    }

    /** @deprecated Prefer {@link create}. Kept for small test catalogs without shortlisting. */
    static fromLlmCategories(categories: LlmCategory[], llmProvider: LlmProvider, id?: string) {
        const entries = categories.map((category) => ({
            categoryId: category.categoryId,
            shortLabel: category.label,
            representativeText: category.label,
        }));
        return new LocalLlmClassificationStrategy(entries, llmProvider, categories.length, id);
    }

    /** Updates the category list exposed to the LLM prompt. */
    async refreshCategories(entries: LlmCatalogEntry[]): Promise<void> {
        this.entries = entries;
        this.allowedCategoryIds = entries.map((entry) => entry.categoryId);

        if (this.semanticRanker) {
            await this.semanticRanker.refreshCategories(
                entries.map((entry) => ({
                    categoryId: entry.categoryId,
                    representativeText: entry.representativeText,
                }))
            );
        }
    }

    async classify(data: TextProcessingData): Promise<ClassificationResult> {
        const description = data.normalizedText ?? data.description.trim();

        if (description.length === 0 || this.entries.length === 0) {
            return { categoryId: null, strategyId: this.id };
        }

        const promptCategories = await this.resolvePromptCategories(description);
        const prompt = buildClassificationPrompt(
            description,
            promptCategories.map((entry) => ({
                categoryId: entry.categoryId,
                label: entry.shortLabel,
            }))
        );
        const raw = await this.llmProvider.complete(prompt);
        const allowedIds = promptCategories.map((entry) => entry.categoryId);
        const categoryId = parseCategoryFromLlmResponse(raw, allowedIds);

        return { categoryId, strategyId: this.id };
    }

    private async resolvePromptCategories(description: string): Promise<LlmCatalogEntry[]> {
        if (!this.semanticRanker || this.entries.length <= this.shortlistSize) {
            return this.entries;
        }

        const ranked = await this.semanticRanker.rankTopK(description, this.shortlistSize);
        const byId = new Map(this.entries.map((entry) => [entry.categoryId, entry]));

        return ranked
            .map((item) => byId.get(item.categoryId))
            .filter((entry): entry is LlmCatalogEntry => entry !== undefined);
    }
}
