import { describe, expect, it } from 'vitest';

import { InMemoryQueueAdapter } from '../../../src/queues/InMemoryQueueAdapter';

describe('InMemoryQueueAdapter', () => {
    it('lanza si add se llama antes de process', async () => {
        const q = new InMemoryQueueAdapter<string>('test-queue');
        await expect(q.add('x')).rejects.toThrow(/process\(\) must be called before add/);
    });

    it('ejecuta el callback registrado con process al hacer add', async () => {
        const q = new InMemoryQueueAdapter<number>('q');
        const seen: number[] = [];
        q.process(async (n) => {
            seen.push(n);
        });
        await q.add(1);
        await q.add(2);
        expect(seen).toEqual([1, 2]);
    });

    it('expone queueName', () => {
        const q = new InMemoryQueueAdapter<object>('my-queue');
        expect(q.queueName).toBe('my-queue');
    });
});
