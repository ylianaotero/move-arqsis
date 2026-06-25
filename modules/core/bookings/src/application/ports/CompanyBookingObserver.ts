/** R1 / R4: records company booking latency split by frequent-customer tier. */
export type CompanyBookingTier = 'top_frequent' | 'standard';

export interface CompanyBookingObserver {
    recordCompanyBooking(durationMs: number, tier: CompanyBookingTier): void;
}
