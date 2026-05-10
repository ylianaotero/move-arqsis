import type { IQueue } from './IQueue';

/**
 * Cola en memoria: cada add ejecuta el callback registrado con process de forma asíncrona.
 * Por ahora no se usa Bull/Rabbit, sino una cola en memoria. Mas adelante decidiremos qué cola usar.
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
