import type { Clock } from '@move/shared/application';

export function createFakeClock(now: Date): Clock {
    return {
        now: () => now,
    };
}
