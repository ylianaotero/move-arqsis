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

export class BookingNotFoundError extends Error {
    constructor(message = 'Booking does not exist.') {
        super(message);
        this.name = 'BookingNotFoundError';
    }
}

export class BookingStateConflictError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'BookingStateConflictError';
    }
}
