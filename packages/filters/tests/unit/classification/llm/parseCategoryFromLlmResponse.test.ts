import { describe, expect, it } from 'vitest';

import { parseCategoryFromLlmResponse } from '../../../../src/classification/llm/parseCategoryFromLlmResponse';

const allowed = ['electronics', 'furniture', 'medical'] as const;

describe('parseCategoryFromLlmResponse', () => {
    it('acepta el categoryId en la primera línea', () => {
        expect(parseCategoryFromLlmResponse('electronics', allowed)).toBe('electronics');
    });

    it('acepta NONE como sin categoría', () => {
        expect(parseCategoryFromLlmResponse('NONE', allowed)).toBeNull();
        expect(parseCategoryFromLlmResponse('none\n', allowed)).toBeNull();
    });

    it('ignora comillas y puntuación en el primer token', () => {
        expect(parseCategoryFromLlmResponse('"furniture".', allowed)).toBe('furniture');
    });

    it('devuelve null si el id no está en el catálogo', () => {
        expect(parseCategoryFromLlmResponse('unknown-category', allowed)).toBeNull();
    });

    it('resuelve por única coincidencia contenida en la respuesta', () => {
        expect(parseCategoryFromLlmResponse('La categoría es medical por medicamentos', allowed)).toBe('medical');
    });

    it('devuelve null si hay varios ids posibles en la respuesta', () => {
        expect(
            parseCategoryFromLlmResponse('podría ser electronics o furniture', allowed)
        ).toBeNull();
    });

    it('resuelve respuestas con viñeta markdown `- 270`', () => {
        expect(parseCategoryFromLlmResponse('- 270', ['56', '270'])).toBe('270');
    });

    it('no confunde 56 dentro de 156', () => {
        expect(parseCategoryFromLlmResponse('156', ['56', '156'])).toBe('156');
    });
});
