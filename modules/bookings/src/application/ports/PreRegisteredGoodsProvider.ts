export interface PreRegisteredCompanyGood {
    readonly id: string;
    readonly companyId: string;
    readonly description: string;
    readonly categoryId: string;
    readonly value: number | null;
    readonly size: number | null;
}

/** Port to read a company's pre-registered goods. Implemented by an adapter over the @move/catalog module. */
export interface PreRegisteredGoodsProvider {
    findById(companyId: string, goodId: string): Promise<PreRegisteredCompanyGood | null>;
}
