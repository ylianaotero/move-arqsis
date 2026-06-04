import type { Clock } from '../../src/application/ports/Clock';

/** Deterministic clock for tests: always returns the fixed date. */
export function createFakeClock(now: Date): Clock {
    return {
        now: () => now,
    };
}
