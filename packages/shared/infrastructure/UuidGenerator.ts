import { randomUUID } from 'crypto';

import type { IdGenerator } from '../application/IdGenerator';

/** IdGenerator backed by crypto.randomUUID. */
export class UuidGenerator implements IdGenerator {
    next(): string {
        return randomUUID();
    }
}
