import { describe, expect, it } from 'vitest';

import { LocalLlmClassificationStrategy } from '../../../../src/classification/strategies/LocalLlmClassificationStrategy';
import { normalizeDescription } from '../../../../src/filters/preprocess';
import { createTextProcessingData } from '../../../../src/types/TextProcessingData';
import { createStubLlmProvider } from '../../../doubles/stubLlmProvider';

const categories = [
    { categoryId: 'electronics', label: 'electrónicos, monitor, laptop' },
    { categoryId: 'furniture', label: 'muebles, sillón, mesa' },
    { categoryId: 'medical', label: 'medicamentos, farmacia' },
];

describe('LocalLlmClassificationStrategy', () => {
    it('asigna el categoryId devuelto por el LLM si es válido', async () => {
        const strategy = LocalLlmClassificationStrategy.fromLlmCategories(
            categories,
            createStubLlmProvider('electronics')
        );

        const ctx = normalizeDescription(createTextProcessingData('monitor y teclado'));
        const result = await strategy.classify(ctx);

        expect(result.categoryId).toBe('electronics');
        expect(result.strategyId).toBe('local-llm');
    });

    it('devuelve null si el LLM responde NONE', async () => {
        const strategy = LocalLlmClassificationStrategy.fromLlmCategories(
            categories,
            createStubLlmProvider('NONE')
        );

        const ctx = normalizeDescription(createTextProcessingData('caja genérica'));
        const result = await strategy.classify(ctx);

        expect(result.categoryId).toBeNull();
    });

    it('devuelve null si el LLM devuelve un id fuera del catálogo', async () => {
        const strategy = LocalLlmClassificationStrategy.fromLlmCategories(
            categories,
            createStubLlmProvider('categoria-inventada')
        );

        const result = await strategy.classify(
            normalizeDescription(createTextProcessingData('algo raro'))
        );

        expect(result.categoryId).toBeNull();
    });

    it('incluye la descripción en el prompt enviado al LLM', async () => {
        const strategy = LocalLlmClassificationStrategy.fromLlmCategories(
            categories,
            createStubLlmProvider((prompt) => {
                expect(prompt).toContain('monitor de 27 pulgadas');
                expect(prompt).toContain('electronics');
                return 'furniture';
            })
        );

        await strategy.classify(
            normalizeDescription(createTextProcessingData('monitor de 27 pulgadas'))
        );
    });

    it('devuelve null con descripción vacía sin llamar al LLM de forma útil', async () => {
        let called = false;
        const strategy = LocalLlmClassificationStrategy.fromLlmCategories(
            categories,
            createStubLlmProvider(() => {
                called = true;
                return 'electronics';
            })
        );

        const result = await strategy.classify(createTextProcessingData('   '));

        expect(result.categoryId).toBeNull();
        expect(called).toBe(false);
    });
});
