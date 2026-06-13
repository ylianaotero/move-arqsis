import type { Clock } from '@move/shared/application';

/** Deterministic clock for tests: always returns the fixed date. */
export function createFakeClock(now: Date): Clock {
    return {
        now: () => now,
    };
}
