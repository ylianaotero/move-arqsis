import { describe, expect, it } from 'vitest';
import type { MoveCategory } from '@move/shared/domain';

import { deriveKeywords } from '../../src/bootstrap/deriveKeywords';

function category(overrides: Partial<MoveCategory> = {}): MoveCategory {
    return {
        id: '56',
        nameEn: 'Computer Monitors',
        nameEs: 'Monitores de Computadora',
        description: 'monitores LED',
        ...overrides,
    };
}

describe('deriveKeywords', () => {
    it('derives keywords from both names and adds an approximate singular form', () => {
        const keywords = deriveKeywords(category());

        expect(keywords).toEqual(
            expect.arrayContaining(['monitores', 'monitor', 'computadora', 'computer', 'monitors'])
        );
    });

    it('drops tokens shorter than four characters', () => {
        const keywords = deriveKeywords(category({ nameEn: 'TV Set', nameEs: 'Tele' }));

        expect(keywords).not.toContain('tv');
        expect(keywords).not.toContain('set');
        expect(keywords).toContain('tele');
    });

    it('filters out stopwords', () => {
        const keywords = deriveKeywords(category({ nameEn: 'Home', nameEs: 'Cosas para Casa' }));

        expect(keywords).not.toContain('para');
        expect(keywords).toEqual(expect.arrayContaining(['cosas', 'cosa', 'casa', 'home']));
    });

    it('does not duplicate keywords', () => {
        const keywords = deriveKeywords(category({ nameEn: 'Muebles', nameEs: 'Muebles' }));

        expect(new Set(keywords).size).toBe(keywords.length);
    });

    it('strips the plural "s" for words longer than four characters', () => {
        const keywords = deriveKeywords(category({ nameEn: 'Boxes things', nameEs: 'Cajas' }));

        expect(keywords).toContain('cajas');
        expect(keywords).toContain('caja');
    });
});
