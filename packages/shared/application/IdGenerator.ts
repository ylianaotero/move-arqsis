/**
 * Generates identifiers for domain entities. Abstracted so the domain is not coupled to a concrete
 * implementation (UUID, sequential, etc.).
 */
export interface IdGenerator {
    next(): string;
}
