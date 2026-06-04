/**
 * Provides the current time. Abstracted so use cases stay decoupled from the system clock,
 * which keeps them deterministic and testable.
 */
export interface Clock {
    now(): Date;
}
