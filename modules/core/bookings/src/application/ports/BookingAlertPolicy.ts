/** Resolves `generatesAlerts` for a booking snapshot implemented in core against catalog. */
export interface BookingAlertPolicy {
    bookingGeneratesAlerts(categoryIds: readonly string[]): Promise<boolean>;
}
