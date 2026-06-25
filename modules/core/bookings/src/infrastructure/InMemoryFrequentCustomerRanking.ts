import type { FrequentCustomerRanking } from '../application/ports/FrequentCustomerRanking';

interface BookingRecord {
    customerId: string;
    createdAt: Date;
}

/**
 * In-process ranking for tests and local dev without Postgres.
 * Only counts bookings recorded via {@link recordCompanyBooking}.
 */
export class InMemoryFrequentCustomerRanking implements FrequentCustomerRanking {
    private readonly enterpriseCustomers = new Set<string>();
    private readonly bookings: BookingRecord[] = [];
    private topFrequentIds: string[] = [];

    constructor(
        private readonly limit: number,
        private readonly windowDays: number,
        private readonly clock: () => Date = () => new Date()
    ) {}

    registerEnterpriseCustomer(customerId: string): void {
        this.enterpriseCustomers.add(customerId);
    }

    async isTopFrequent(customerId: string): Promise<boolean> {
        return this.topFrequentIds.includes(customerId);
    }

    async getTopFrequentCustomerIds(): Promise<string[]> {
        return [...this.topFrequentIds];
    }

    async recordCompanyBooking(customerId: string, createdAt: Date): Promise<void> {
        this.enterpriseCustomers.add(customerId);
        this.bookings.push({ customerId, createdAt });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        const windowStart = this.clock().getTime() - this.windowDays * 24 * 60 * 60 * 1000;
        const counts = new Map<string, number>();

        for (const booking of this.bookings) {
            if (booking.createdAt.getTime() < windowStart) {
                continue;
            }
            if (!this.enterpriseCustomers.has(booking.customerId)) {
                continue;
            }
            counts.set(booking.customerId, (counts.get(booking.customerId) ?? 0) + 1);
        }

        this.topFrequentIds = [...counts.entries()]
            .sort((left, right) => {
                const byCount = right[1] - left[1];
                return byCount !== 0 ? byCount : left[0].localeCompare(right[0]);
            })
            .slice(0, this.limit)
            .map(([customerId]) => customerId);
    }
}
