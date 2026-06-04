/**
 * Data for a good as entered by the individual customer when creating a booking (F4.1).
 * The MOVE category is not entered: it is inferred from the description.
 */
export interface GoodInput {
    readonly description: string;
    /** Estimated value (optional per the spec). */
    readonly value?: number;
    /** Approximate size or volume (optional per the spec). */
    readonly size?: number;
}

/**
 * A good already added to a booking. `categoryId` stays null while the MOVE category
 * could not be determined from the description.
 */
export interface Good extends GoodInput {
    categoryId: string | null;
}

export function createGood(input: GoodInput): Good {
    return {
        description: input.description,
        value: input.value,
        size: input.size,
        categoryId: null,
    };
}
