/**
 * Ranks enterprise customers by weekly booking volume and exposes the top-N frequent tier.
 */
export interface FrequentCustomerRanking {
    /** Whether the customer is in the current top-N frequent enterprise tier. */
    isTopFrequent(customerId: string): Promise<boolean>;

    /** Ordered list of the current top-N frequent enterprise customer ids (highest volume first). */
    getTopFrequentCustomerIds(): Promise<string[]>;

    /** Records a persisted company booking so weekly counters stay fresh between refreshes. */
    recordCompanyBooking(customerId: string, createdAt: Date): Promise<void>;

    /** Rebuilds the top-N set from historical booking data. */
    refresh(): Promise<void>;
}
