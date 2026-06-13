export interface GoodInput {
    readonly description: string;
    readonly value?: number;
    readonly size?: number;
}

/** A good already added to a booking. */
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

/** For company bookings, whose goods skip text classification. */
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
