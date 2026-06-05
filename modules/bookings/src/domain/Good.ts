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

/**
 * Builds a good that already has a MOVE category assigned. Used for company bookings (F4.2), whose
 * goods come from the company's pre-registered data (F3) and therefore skip text classification.
 */
export function createPreClassifiedGood(input: {
    description: string;
    categoryId: string;
    value?: number;
    size?: number;
}): Good {
    return {
        description: input.description,
        value: input.value,
        size: input.size,
        categoryId: input.categoryId,
    };
}
