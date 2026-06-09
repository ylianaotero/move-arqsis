import type { SyncFilterFunction } from '../pipeline/Pipeline';
import type { TextProcessingData } from '../types/TextProcessingData';

/**
 * Normalizes the text: trims, collapses whitespace and converts it to lowercase.
 */
export const normalizeDescription: SyncFilterFunction<TextProcessingData> = (ctx) => {
    const normalizedText = ctx.description.trim().replace(/\s+/g, ' ').toLowerCase();
    return { ...ctx, normalizedText };
};

/**
 * Splits the normalized text into tokens by spaces. If there is no content, returns an empty list.
 */
export const tokenizeDescription: SyncFilterFunction<TextProcessingData> = (ctx) => {
    let normalizedForSplit = ctx.normalizedText; 

    // in case this filter is run without having gone through the normalization filter
    if (normalizedForSplit === undefined) {
        normalizedForSplit = '';
    }

    let tokens: string[];
    if (normalizedForSplit.length === 0) {
        tokens = [];
    } else {
        const parts = normalizedForSplit.split(/\s+/);
        tokens = parts.filter((part) => part.length > 0);
    }

    return { ...ctx, tokens };
};
