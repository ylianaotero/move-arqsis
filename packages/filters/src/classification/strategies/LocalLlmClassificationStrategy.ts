import type { ClassificationStrategy } from '../ClassificationStrategy';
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

/**
 * Classification with local generative AI. The LLM picks a categoryId from the MOVE catalog
 * based on a prompt built with the preprocessed description.
 */
export class LocalLlmClassificationStrategy implements ClassificationStrategy {
    readonly id: string;
    private allowedCategoryIds: string[];

    constructor(
        private categories: LlmCategory[],
        private readonly llmProvider: LlmProvider,
        id = 'local-llm'
    ) {
        this.id = id;
        this.allowedCategoryIds = categories.map((c) => c.categoryId);
    }

    /** Updates the category list exposed to the LLM prompt. */
    refreshCategories(categories: LlmCategory[]): void {
        this.categories = categories;
        this.allowedCategoryIds = categories.map((category) => category.categoryId);
    }

    async classify(data: TextProcessingData): Promise<ClassificationResult> {
        const description = data.normalizedText ?? data.description.trim();

        if (description.length === 0 || this.categories.length === 0) {
            return { categoryId: null, strategyId: this.id };
        }

        const prompt = buildClassificationPrompt(description, this.categories);
        const raw = await this.llmProvider.complete(prompt);

        const categoryId = parseCategoryFromLlmResponse(raw, this.allowedCategoryIds);

        return { categoryId, strategyId: this.id };
    }
}
