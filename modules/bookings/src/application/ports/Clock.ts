/**
 * Time abstraction. Allows validating "future date" deterministically and testably.
 */
export interface Clock {
    now(): Date;
}
