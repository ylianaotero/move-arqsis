/**
 * A company's pre-registered good (F3) as seen by the bookings module. It is the minimal shape the
 * company-booking use case (F4.2) needs: the description and the category already chosen by the
 * company, plus identifiers to validate ownership.
 */
export interface PreRegisteredCompanyGood {
    readonly id: string;
    readonly companyId: string;
    readonly description: string;
    readonly categoryId: string;
    readonly value: number | null;
    readonly size: number | null;
}

/**
 * Port to read a company's pre-registered goods. Implemented by an adapter over the catalog module
 * so the bookings module stays decoupled from it (ports & adapters).
 */
export interface PreRegisteredGoodsProvider {
    findById(companyId: string, goodId: string): Promise<PreRegisteredCompanyGood | null>;
}
