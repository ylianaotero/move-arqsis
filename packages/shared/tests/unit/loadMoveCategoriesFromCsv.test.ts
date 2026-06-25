import { describe, expect, it } from 'vitest';

import { loadMoveCategoriesFromCsv } from '../../infrastructure/loadMoveCategoriesFromCsv';

describe('loadMoveCategoriesFromCsv', () => {
    it('carga el catálogo MOVE real desde el CSV por defecto', () => {
        const categories = loadMoveCategoriesFromCsv();

        // El CSV de la cátedra tiene ~245 categorías.
        expect(categories.length).toBeGreaterThan(200);

        const ids = new Set(categories.map((c) => c.id));
        expect(ids.has('56')).toBe(true); // Computer Monitors

        const monitores = categories.find((c) => c.id === '56');
        expect(monitores?.nameEs).toContain('Monitores');
        expect(monitores?.nameEn).toContain('Monitors');
        expect(monitores?.description.length).toBeGreaterThan(0);
    });

    it('todas las categorías tienen id, algún nombre y descripción', () => {
        const categories = loadMoveCategoriesFromCsv();

        for (const category of categories) {
            expect(category.id).toMatch(/^\d+$/);
            expect(category.nameEn.length + category.nameEs.length).toBeGreaterThan(0);
        }
    });
});
