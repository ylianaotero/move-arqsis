import { describe, expect, it } from 'vitest';

import { normalizeDescription, tokenizeDescription } from '../../../src/filters/preprocess';
import { Pipeline } from '../../../src/pipeline/Pipeline';
import { InMemoryQueueAdapter } from '../../../src/queues/InMemoryQueueAdapter';
import { createTextProcessingData, type TextProcessingData } from '../../../src/types/TextProcessingData';

function memoryQueueFactory(): (name: string) => InMemoryQueueAdapter<TextProcessingData> {
    return (name: string) => new InMemoryQueueAdapter<TextProcessingData>(name);
}

describe('Pipeline', () => {
    it('encadena filtros y emite finalOutput con el resultado del ultimo filtro', async () => {
        const pipeline = new Pipeline<TextProcessingData>(
            [normalizeDescription, tokenizeDescription],
            memoryQueueFactory()
        );

        const outputPromise = new Promise<TextProcessingData>((resolve, reject) => {
            pipeline.once('finalOutput', resolve);
            pipeline.once('errorInFilter', reject);
        });

        await pipeline.processInput(createTextProcessingData('  Hola   mundo  '));
        const result = await outputPromise;

        expect(result.normalizedText).toBe('hola mundo');
        expect(result.tokens).toEqual(['hola', 'mundo']);
        expect(result.description).toBe('  Hola   mundo  ');
    });

    it('emite errorInFilter cuando un filtro lanza', async () => {
        const pipeline = new Pipeline<TextProcessingData>(
            [
                () => {
                    throw new Error('fallo de prueba');
                },
            ],
            memoryQueueFactory()
        );

        const errorPromise = new Promise<unknown>((resolve) => {
            pipeline.once('errorInFilter', (err, data) => {
                resolve({ err, data });
            });
        });

        const input = createTextProcessingData('x');
        await pipeline.processInput(input);

        const payload = (await errorPromise) as { err: unknown; data: TextProcessingData };
        expect((payload.err as Error).message).toBe('fallo de prueba');
        expect(payload.data).toEqual(input);
    });

    it('processInput no falla si la lista de filtros esta vacia', async () => {
        const pipeline = new Pipeline<TextProcessingData>([], memoryQueueFactory());
        await expect(pipeline.processInput(createTextProcessingData('x'))).resolves.toBeUndefined();
    });
});
