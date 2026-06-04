import type { Clock } from '../application/Clock';

/** Clock backed by the system time. */
export class SystemClock implements Clock {
    now(): Date {
        return new Date();
    }
}
