/**
 * A good a company customer pre-registers (F3): a textual description already associated with a
 * MOVE category and, optionally, a frequent origin/destination. F4.2 will use this to create
 * company bookings without running text classification.
 */
export interface PreRegisteredGood {
    readonly id: string;
    readonly companyId: string;
    description: string;
    categoryId: string;
    value: number | null;
    size: number | null;
    origin: string | null;
    destination: string | null;
    readonly createdAt: Date;
    updatedAt: Date;
}

export interface CompanyPreRegistration {
    readonly companyId: string;
    readonly goods: PreRegisteredGood[];
}
