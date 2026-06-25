import type { IQueue } from './IQueue';

/**
 * In-memory queue: each add runs the callback registered with process asynchronously.
 * For now Bull/Rabbit is not used, but an in-memory queue. We will decide which queue to use later.
 */
export class InMemoryQueueAdapter<T> implements IQueue<T> {
    private handler?: (data: T) => Promise<void>;

    constructor(private readonly _queueName: string) {}

    get queueName(): string {
        return this._queueName;
    }

    async add(data: T): Promise<void> {
        if (!this.handler) {
            throw new Error(`InMemoryQueueAdapter(${this._queueName}): process() must be called before add()`);
        }
        await this.handler(data);
    }

    process(callback: (data: T) => Promise<void>): void {
        this.handler = callback;
    }
}
