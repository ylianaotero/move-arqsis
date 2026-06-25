import type { IdGenerator } from '../application/IdGenerator';

export class SequentialNumericIdGenerator implements IdGenerator {
    private nextValue: number;

    constructor(start = 1) {
        this.nextValue = Math.max(1, Math.floor(start));
    }

    next(): string {
        return String(this.nextValue++);
    }
}
