import type { CompanyBookingObserver, CompanyBookingTier } from '@move/bookings';
import type { MoveMetricsRegistry } from '@move/shared/infrastructure';

export function createPrometheusCompanyBookingObserver(
    metrics: MoveMetricsRegistry
): CompanyBookingObserver {
    return {
        recordCompanyBooking(durationMs: number, tier: CompanyBookingTier): void {
            const seconds = durationMs / 1000;
            metrics.companyBookingsTotal.inc({ tier });
            metrics.companyBookingDurationSeconds.observe({ tier }, seconds);
        },
    };
}
