import type { UsedCategoryMarker } from '../../src/application/ports/UsedCategoryMarker';

export interface RecordingUsedCategoryMarker extends UsedCategoryMarker {
    readonly markedCategoryIds: string[][];
}

export function createRecordingUsedCategoryMarker(): RecordingUsedCategoryMarker {
    const markedCategoryIds: string[][] = [];
    return {
        markedCategoryIds,
        async markCategoriesUsed(categoryIds) {
            markedCategoryIds.push(categoryIds);
        },
    };
}
