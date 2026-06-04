/**
 * Validation error for booking data (non-future date, no goods, etc.).
 * Groups all detected problems so they can be reported together.
 */
export class BookingValidationError extends Error {
    constructor(public readonly errors: string[]) {
        super(`Invalid booking: ${errors.join('; ')}`);
        this.name = 'BookingValidationError';
    }
}
