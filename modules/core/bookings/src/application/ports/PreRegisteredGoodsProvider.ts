export interface PreRegisteredCatalogGood {
    readonly id: string;
    readonly userId: string;
    readonly description: string;
    readonly categoryId: string;
    readonly value: number | null;
    readonly size: number | null;
}

/** Port to read a company user's pre-registered goods. Implemented by an adapter over the @move/catalog module. */
export interface PreRegisteredGoodsProvider {
    findById(userId: string, goodId: string): Promise<PreRegisteredCatalogGood | null>;
}
