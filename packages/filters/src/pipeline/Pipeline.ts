import { EventEmitter } from 'events';

import type { IQueue } from '../queues/IQueue';

export type SyncFilterFunction<T> = (input: T) => T;

export type FilterFunction<T> = SyncFilterFunction<T> | ((input: T) => Promise<T>);

export class Pipeline<T> extends EventEmitter {
    private readonly filters: FilterFunction<T>[];
    private readonly filterQueues: { filter: FilterFunction<T>; queue: IQueue<T> }[];

    constructor(filters: FilterFunction<T>[], queueFactory: (name: string) => IQueue<T>) {
        super();
        this.filters = filters;
        this.filterQueues = [];
        this.setupQueues(queueFactory);
    }

    private setupQueues(queueFactory: (name: string) => IQueue<T>): void {
        this.filters.forEach((filter, index) => {
            const queueName = `filter-queue-${index}`;
            const filterQueue = queueFactory(queueName);
            this.filterQueues.push({ filter, queue: filterQueue });

            filterQueue.process(async (data: T) => {
                try {
                    const filteredData = await filter(data);
                    this.enqueueNextFilter(index, filteredData);
                } catch (err) {
                    this.emit('errorInFilter', err, data);
                }
            });
        });
    }

    private enqueueNextFilter(currentFilterIndex: number, data: T): void {
        const nextFilter = this.filterQueues[currentFilterIndex + 1];
        if (nextFilter) {
            void nextFilter.queue.add(data);
        } else {
            this.emit('finalOutput', data);
        }
    }

    public async processInput(input: T): Promise<void> {
        if (this.filterQueues.length > 0) {
            await this.filterQueues[0].queue.add(input);
        }
    }
}
