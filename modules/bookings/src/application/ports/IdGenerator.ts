/**
 * Generates identifiers for bookings. Abstracted so the domain is not coupled
 * to a concrete implementation (UUID, sequential, etc.).
 */
export interface IdGenerator {
    next(): string;
}
